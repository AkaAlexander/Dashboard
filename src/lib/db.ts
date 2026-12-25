import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { DEFAULT_CATEGORIES, DEFAULT_INCOME, type Kind } from "./categories";
import type { Priority } from "./task-parse";
import { normalize } from "./text";

export type Category = { id: number; name: string; color: string; keywords: string[]; position: number; kind: Kind };
/** A record of money going out (kind "expense") or coming in (kind "income"). The table keeps its first name. */
export type Expense = {
  id: number;
  kind: Kind;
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
     position INTEGER NOT NULL DEFAULT 0,
     kind TEXT NOT NULL DEFAULT 'expense'
   )`,
  // AUTOINCREMENT: ids are never reused, so a late "Deshacer" cannot touch a newer expense.
  `CREATE TABLE IF NOT EXISTS expenses (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     amount_cents INTEGER NOT NULL,
     category_id INTEGER,
     concept TEXT NOT NULL DEFAULT '',
     said TEXT,
     date TEXT NOT NULL,
     kind TEXT NOT NULL DEFAULT 'expense',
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
    await migrate(client);
    return client;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

const seed = (list: typeof DEFAULT_CATEGORIES, kind: Kind, from: number) =>
  list.map((c, i) => ({
    sql: "INSERT OR IGNORE INTO categories (name, color, keywords, position, kind) VALUES (?, ?, ?, ?, ?)",
    args: [c.name, c.color, JSON.stringify(c.keywords), from + i, kind],
  }));

/** Brings any database up to date. `PRAGMA user_version` records the steps already done. */
async function migrate(client: Client) {
  const version = Number((await client.execute("PRAGMA user_version")).rows[0].user_version);
  if (version < 1) await migrateIncome(client);
  // Step 2: the to-do list.
  if (version < 2) {
    await client.batch(
      [
        `CREATE TABLE IF NOT EXISTS tasks (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           title TEXT NOT NULL,
           priority TEXT NOT NULL DEFAULT 'normal',
           done_at TEXT,
           pomodoros INTEGER NOT NULL DEFAULT 0,
           said TEXT,
           created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         )`,
        "PRAGMA user_version = 2",
      ],
      "write",
    );
  }
  // Step 3: time measured with the stopwatch on each task.
  if (version < 3) {
    const { rows } = await client.execute("PRAGMA table_info(tasks)");
    await client.batch(
      [...(rows.some((r) => r.name === "seconds") ? [] : ["ALTER TABLE tasks ADD COLUMN seconds INTEGER NOT NULL DEFAULT 0"]), "PRAGMA user_version = 3"],
      "write",
    );
  }
}

/** Step 1: income. Databases made before it get the kind columns and the income types. */
async function migrateIncome(client: Client) {
  const has = async (table: string) =>
    (await client.execute(`PRAGMA table_info(${table})`)).rows.some((r) => r.name === "kind");
  const steps: { sql: string; args?: (string | number)[] }[] = [];
  for (const table of ["categories", "expenses"]) {
    if (!(await has(table))) steps.push({ sql: `ALTER TABLE ${table} ADD COLUMN kind TEXT NOT NULL DEFAULT 'expense'` });
  }
  const { rows } = await client.execute("SELECT COUNT(*) AS n FROM categories");
  if (Number(rows[0].n) === 0) steps.push(...seed(DEFAULT_CATEGORIES, "expense", 0));
  steps.push(...seed(DEFAULT_INCOME, "income", 100));
  steps.push({ sql: "PRAGMA user_version = 1" });
  await client.batch(steps, "write");
}

type Row = Record<string, unknown>;

const toCategory = (r: Row): Category => ({
  id: Number(r.id),
  name: String(r.name),
  color: String(r.color),
  keywords: JSON.parse(String(r.keywords)) as string[],
  position: Number(r.position),
  kind: r.kind === "income" ? "income" : "expense",
});

const toExpense = (r: Row): Expense => ({
  id: Number(r.id),
  kind: r.kind === "income" ? "income" : "expense",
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

export async function createCategory(c: { name: string; color: string; keywords: string[]; kind: Kind }): Promise<Category> {
  const client = await db();
  const { rows } = await client.execute({
    sql: `INSERT INTO categories (name, color, keywords, position, kind)
          VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM categories), ?) RETURNING *`,
    args: [c.name, c.color, JSON.stringify(cleanKeywords(c.keywords)), c.kind],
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

/** Remembers a word for a category ("cortefiel" → Ropa), removing it from any other of the same kind. */
export async function learnKeyword(categoryId: number, word: string): Promise<string | null> {
  const kw = normalize(word).replace(/\s+/g, " ");
  if (kw.length < 2) return null;
  const all = await listCategories();
  const kind = all.find((c) => c.id === categoryId)?.kind;
  const cats = all.filter((c) => c.kind === kind);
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
      sql: `INSERT INTO expenses (kind, amount_cents, category_id, concept, said, date, created_at)
            VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) RETURNING *`,
      args: [e.kind, e.amountCents, e.categoryId, e.concept, e.said, e.date, e.createdAt ?? null],
    })),
    "write",
  );
  return results.map((r) => toExpense(r.rows[0]));
}

/** A record always has the kind of its category: choosing an income type makes it income. */
export async function updateExpense(id: number, e: Partial<Pick<Expense, "amountCents" | "categoryId" | "concept" | "date" | "kind">>): Promise<Expense | null> {
  const current = await getExpense(id);
  if (!current) return null;
  const next = { ...current, ...e };
  if (next.categoryId !== null) {
    const { rows } = await (await db()).execute({ sql: "SELECT kind FROM categories WHERE id = ?", args: [next.categoryId] });
    if (rows[0]) next.kind = rows[0].kind === "income" ? "income" : "expense";
  }
  const { rows } = await (await db()).execute({
    sql: "UPDATE expenses SET amount_cents = ?, category_id = ?, concept = ?, date = ?, kind = ? WHERE id = ? RETURNING *",
    args: [next.amountCents, next.categoryId, next.concept, next.date, next.kind, id],
  });
  return rows[0] ? toExpense(rows[0]) : null;
}

export async function deleteExpenses(ids: number[]): Promise<Expense[]> {
  if (!ids.length) return [];
  const marks = ids.map(() => "?").join(",");
  const { rows } = await (await db()).execute({ sql: `DELETE FROM expenses WHERE id IN (${marks}) RETURNING *`, args: ids });
  return rows.map(toExpense);
}

/** The newest records that match what was said ("el de gasolina de ayer", "el último ingreso"). */
export async function findTargets(t: { count: number; categoryId: number | null; text: string | null; date: string | null; kind?: Kind | null }): Promise<Expense[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (t.kind) {
    where.push("kind = ?");
    args.push(t.kind);
  }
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

// ---------- tasks ----------

/** A to-do: pending while `doneAt` is null. `pomodoros` counts the focus periods spent on it, `seconds` the stopwatch time. */
export type Task = {
  id: number;
  title: string;
  priority: Priority;
  done: boolean;
  doneAt: string | null;
  pomodoros: number;
  seconds: number;
  said: string | null;
  createdAt: string;
};
export type NewTask = { title: string; priority: Priority; said?: string | null; doneAt?: string | null; pomodoros?: number; seconds?: number; createdAt?: string };

const toTask = (r: Row): Task => ({
  id: Number(r.id),
  title: String(r.title),
  priority: r.priority === "high" || r.priority === "low" ? r.priority : "normal",
  done: r.done_at !== null,
  doneAt: r.done_at === null ? null : String(r.done_at),
  pomodoros: Number(r.pomodoros),
  seconds: Number(r.seconds ?? 0),
  said: r.said === null ? null : String(r.said),
  createdAt: String(r.created_at),
});

/** Pending first (most urgent, then oldest), then the done ones (latest first). */
export async function listTasks(): Promise<Task[]> {
  const { rows } = await (await db()).execute(
    `SELECT * FROM tasks ORDER BY done_at IS NOT NULL,
       CASE WHEN done_at IS NULL THEN CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END END,
       CASE WHEN done_at IS NULL THEN created_at END, done_at DESC, id`,
  );
  return rows.map(toTask);
}

export async function getTask(id: number): Promise<Task | null> {
  const { rows } = await (await db()).execute({ sql: "SELECT * FROM tasks WHERE id = ?", args: [id] });
  return rows[0] ? toTask(rows[0]) : null;
}

export async function createTasks(items: NewTask[]): Promise<Task[]> {
  if (!items.length) return [];
  const results = await (await db()).batch(
    items.map((t) => ({
      sql: `INSERT INTO tasks (title, priority, said, done_at, pomodoros, seconds, created_at)
            VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) RETURNING *`,
      args: [t.title, t.priority, t.said ?? null, t.doneAt ?? null, t.pomodoros ?? 0, t.seconds ?? 0, t.createdAt ?? null],
    })),
    "write",
  );
  return results.map((r) => toTask(r.rows[0]));
}

/** `done` stamps or clears the date it was finished; `doneAt` puts back an exact one (undo). */
export async function updateTask(
  id: number,
  c: { title?: string; priority?: Priority; done?: boolean; doneAt?: string | null; pomodoros?: number; addPomodoro?: boolean; seconds?: number; addSeconds?: number },
): Promise<Task | null> {
  const current = await getTask(id);
  if (!current) return null;
  let doneAt = current.doneAt;
  if (c.done !== undefined) doneAt = c.done ? (current.doneAt ?? new Date().toISOString()) : null;
  if (c.doneAt !== undefined) doneAt = c.doneAt;
  const pomodoros = c.pomodoros ?? current.pomodoros + (c.addPomodoro ? 1 : 0);
  const seconds = c.seconds ?? current.seconds + (c.addSeconds ?? 0);
  const { rows } = await (await db()).execute({
    sql: "UPDATE tasks SET title = ?, priority = ?, done_at = ?, pomodoros = ?, seconds = ? WHERE id = ? RETURNING *",
    args: [c.title ?? current.title, c.priority ?? current.priority, doneAt, pomodoros, seconds, id],
  });
  return rows[0] ? toTask(rows[0]) : null;
}

export async function deleteTasks(ids: number[]): Promise<Task[]> {
  if (!ids.length) return [];
  const marks = ids.map(() => "?").join(",");
  const { rows } = await (await db()).execute({ sql: `DELETE FROM tasks WHERE id IN (${marks}) RETURNING *`, args: ids });
  return rows.map(toTask);
}
