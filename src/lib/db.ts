import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { DEFAULT_CATEGORIES } from "./categories";
import { normalize } from "./text";

export type Category = { id: number; name: string; color: string; keywords: string[]; position: number };
export type Expense = {
  id: number;
  amountCents: number;
  categoryId: number | null;
  concept: string;
  said: string | null;
  date: string;
  createdAt: string;
};
export type NewExpense = Omit<Expense, "id" | "createdAt"> & { createdAt?: string };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS categories (
     id INTEGER PRIMARY KEY,
     name TEXT NOT NULL UNIQUE,
     color TEXT NOT NULL,
     keywords TEXT NOT NULL DEFAULT '[]',
     position INTEGER NOT NULL DEFAULT 0
   )`,
  // AUTOINCREMENT: ids are never reused, so a late "Deshacer" cannot touch a newer expense.
  `CREATE TABLE IF NOT EXISTS expenses (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     amount_cents INTEGER NOT NULL,
     category_id INTEGER,
     concept TEXT NOT NULL DEFAULT '',
     said TEXT,
     date TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  `CREATE INDEX IF NOT EXISTS expenses_date ON expenses(date)`,
];

let ready: Promise<Client> | null = null;

/** The database: a local SQLite file by default; a Turso URL works the same (phase 2). */
export function db(): Promise<Client> {
  ready ??= (async () => {
    const url = process.env.DATABASE_URL || "file:data/dashboard.db";
    if (url.startsWith("file:")) fs.mkdirSync(path.dirname(path.resolve(url.slice(5))), { recursive: true });
    const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
    await client.batch(SCHEMA, "write");
    const { rows } = await client.execute("SELECT COUNT(*) AS n FROM categories");
    if (Number(rows[0].n) === 0) {
      await client.batch(
        DEFAULT_CATEGORIES.map((c, i) => ({
          sql: "INSERT INTO categories (name, color, keywords, position) VALUES (?, ?, ?, ?)",
          args: [c.name, c.color, JSON.stringify(c.keywords), i],
        })),
        "write",
      );
    }
    return client;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

type Row = Record<string, unknown>;

const toCategory = (r: Row): Category => ({
  id: Number(r.id),
  name: String(r.name),
  color: String(r.color),
  keywords: JSON.parse(String(r.keywords)) as string[],
  position: Number(r.position),
});

const toExpense = (r: Row): Expense => ({
  id: Number(r.id),
  amountCents: Number(r.amount_cents),
  categoryId: r.category_id === null ? null : Number(r.category_id),
  concept: String(r.concept),
  said: r.said === null ? null : String(r.said),
  date: String(r.date),
  createdAt: String(r.created_at),
});

// ---------- categories ----------

export async function listCategories(): Promise<Category[]> {
  const { rows } = await (await db()).execute("SELECT * FROM categories ORDER BY position, id");
  return rows.map(toCategory);
}

export async function createCategory(c: { name: string; color: string; keywords: string[] }): Promise<Category> {
  const client = await db();
  const { rows } = await client.execute({
    sql: `INSERT INTO categories (name, color, keywords, position)
          VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM categories)) RETURNING *`,
    args: [c.name, c.color, JSON.stringify(cleanKeywords(c.keywords))],
  });
  return toCategory(rows[0]);
}

export async function updateCategory(id: number, c: { name?: string; color?: string; keywords?: string[] }): Promise<Category | null> {
  const { rows } = await (await db()).execute({
    sql: `UPDATE categories SET name = COALESCE(?, name), color = COALESCE(?, color), keywords = COALESCE(?, keywords)
          WHERE id = ? RETURNING *`,
    args: [c.name ?? null, c.color ?? null, c.keywords ? JSON.stringify(cleanKeywords(c.keywords)) : null, id],
  });
  return rows[0] ? toCategory(rows[0]) : null;
}

/** Its expenses are kept, without a category, so the app asks again. */
export async function deleteCategory(id: number): Promise<void> {
  await (await db()).batch(
    [
      { sql: "UPDATE expenses SET category_id = NULL WHERE category_id = ?", args: [id] },
      { sql: "DELETE FROM categories WHERE id = ?", args: [id] },
    ],
    "write",
  );
}

/** Remembers a word for a category ("cortefiel" → Ropa), removing it from any other. */
export async function learnKeyword(categoryId: number, word: string): Promise<string | null> {
  const kw = normalize(word).replace(/\s+/g, " ");
  if (kw.length < 2) return null;
  const cats = await listCategories();
  const client = await db();
  const writes = cats
    .filter((c) => c.id === categoryId || c.keywords.map(normalize).includes(kw))
    .map((c) => ({
      sql: "UPDATE categories SET keywords = ? WHERE id = ?",
      args: [JSON.stringify(c.id === categoryId ? cleanKeywords([...c.keywords, kw]) : c.keywords.filter((k) => normalize(k) !== kw)), c.id],
    }));
  await client.batch(writes, "write");
  return kw;
}

function cleanKeywords(list: string[]): string[] {
  return [...new Set(list.map((k) => normalize(k).replace(/\s+/g, " ")).filter(Boolean))];
}

// ---------- expenses ----------

export async function listExpenses(month: string): Promise<Expense[]> {
  const { rows } = await (await db()).execute({
    sql: "SELECT * FROM expenses WHERE date LIKE ? ORDER BY date DESC, created_at DESC, id DESC",
    args: [`${month}-%`],
  });
  return rows.map(toExpense);
}

/** Expenses still waiting for a category, from any month. */
export async function listUncategorized(): Promise<Expense[]> {
  const { rows } = await (await db()).execute("SELECT * FROM expenses WHERE category_id IS NULL ORDER BY created_at, id LIMIT 50");
  return rows.map(toExpense);
}

export async function getExpense(id: number): Promise<Expense | null> {
  const { rows } = await (await db()).execute({ sql: "SELECT * FROM expenses WHERE id = ?", args: [id] });
  return rows[0] ? toExpense(rows[0]) : null;
}

export async function createExpenses(items: NewExpense[]): Promise<Expense[]> {
  if (!items.length) return [];
  const results = await (await db()).batch(
    items.map((e) => ({
      sql: `INSERT INTO expenses (amount_cents, category_id, concept, said, date, created_at)
            VALUES (?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) RETURNING *`,
      args: [e.amountCents, e.categoryId, e.concept, e.said, e.date, e.createdAt ?? null],
    })),
    "write",
  );
  return results.map((r) => toExpense(r.rows[0]));
}

export async function updateExpense(id: number, e: Partial<Pick<Expense, "amountCents" | "categoryId" | "concept" | "date">>): Promise<Expense | null> {
  const current = await getExpense(id);
  if (!current) return null;
  const next = { ...current, ...e };
  const { rows } = await (await db()).execute({
    sql: "UPDATE expenses SET amount_cents = ?, category_id = ?, concept = ?, date = ? WHERE id = ? RETURNING *",
    args: [next.amountCents, next.categoryId, next.concept, next.date, id],
  });
  return rows[0] ? toExpense(rows[0]) : null;
}

export async function deleteExpenses(ids: number[]): Promise<Expense[]> {
  if (!ids.length) return [];
  const marks = ids.map(() => "?").join(",");
  const { rows } = await (await db()).execute({ sql: `DELETE FROM expenses WHERE id IN (${marks}) RETURNING *`, args: ids });
  return rows.map(toExpense);
}

/** The newest expenses that match what was said ("el de gasolina de ayer"). */
export async function findTargets(t: { count: number; categoryId: number | null; text: string | null; date: string | null }): Promise<Expense[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (t.categoryId !== null) {
    where.push("category_id = ?");
    args.push(t.categoryId);
  }
  if (t.date) {
    where.push("date = ?");
    args.push(t.date);
  }
  const { rows } = await (await db()).execute({
    sql: `SELECT * FROM expenses ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
          ORDER BY created_at DESC, id DESC LIMIT 200`,
    args,
  });
  let found = rows.map(toExpense);
  if (t.text) found = found.filter((e) => normalize(e.concept).includes(t.text!));
  return found.slice(0, t.count);
}
