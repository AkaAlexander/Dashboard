"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { UNCATEGORIZED } from "@/lib/categories";
import { api } from "@/lib/client";
import type { Category, Expense } from "@/lib/db";
import type { SayResult } from "@/lib/say";
import { addMonths, money, monthLabel } from "@/lib/text";
import { ExpenseList } from "./ExpenseList";
import { SpendingChart, type Slice } from "./SpendingChart";
import { VoiceBox } from "./VoiceBox";

type Props = { month: string; today: string; categories: Category[]; expenses: Expense[]; uncategorized: Expense[] };
type Toast = { message: string; tone: "ok" | "error"; undo?: () => Promise<unknown> };

export function Dashboard({ month, today, categories, expenses, uncategorized }: Props) {
  const router = useRouter();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const nameOf = (id: number | null) => (id === null ? UNCATEGORIZED.name : (byId.get(id)?.name ?? UNCATEGORIZED.name));
  const asking = uncategorized[0] ?? null;

  function show(t: Toast) {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = setTimeout(() => setToast(null), t.undo ? 8000 : 5000);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const refresh = () => router.refresh();
  const error = (message: string) => show({ message, tone: "error" });
  const restore = (list: Expense[]) => api("POST", "/api/expenses", { items: list });
  const describe = (e: Expense) => `${e.concept || nameOf(e.categoryId)} ${money(e.amountCents)}`;

  function onResult(r: SayResult) {
    switch (r.kind) {
      case "none":
        return error(r.reason);
      case "added": {
        const [first] = r.expenses;
        const total = r.expenses.reduce((s, e) => s + e.amountCents, 0);
        show({
          tone: "ok",
          message:
            r.expenses.length === 1
              ? `Añadido: ${money(first.amountCents)} · ${nameOf(first.categoryId)}`
              : `Añadidos ${r.expenses.length} gastos · ${money(total)}`,
          undo: () => Promise.all(r.expenses.map((e) => api("DELETE", `/api/expenses/${e.id}`))),
        });
        break;
      }
      case "deleted":
        show({
          tone: "ok",
          message: r.expenses.length === 1 ? `Borrado: ${describe(r.expenses[0])}` : `Borrados ${r.expenses.length} gastos`,
          undo: () => restore(r.expenses),
        });
        break;
      case "updated":
      case "answered": {
        const { before, after } = r;
        const parts = [
          before.amountCents !== after.amountCents && `${money(before.amountCents)} → ${money(after.amountCents)}`,
          before.categoryId !== after.categoryId && `${nameOf(before.categoryId)} → ${nameOf(after.categoryId)}`,
          before.date !== after.date && `${before.date} → ${after.date}`,
        ].filter(Boolean);
        const learned = r.kind === "answered" && r.learned ? `. La próxima vez reconoceré «${r.learned}»` : "";
        show({
          tone: "ok",
          message: `${r.kind === "answered" ? "Anotado" : "Cambiado"}: ${after.concept || nameOf(after.categoryId)} · ${parts.join(", ")}${learned}`,
          undo: () =>
            api("PATCH", `/api/expenses/${before.id}`, { amountCents: before.amountCents, categoryId: before.categoryId, date: before.date }),
        });
        break;
      }
    }
    refresh();
  }

  async function answer(categoryId: number) {
    if (!asking) return;
    try {
      const { learned } = await api<{ learned: string | null }>("PATCH", `/api/expenses/${asking.id}`, { categoryId, learn: true });
      show({
        tone: "ok",
        message: `Anotado en ${nameOf(categoryId)}${learned ? `. La próxima vez reconoceré «${learned}»` : ""}`,
        undo: () => api("PATCH", `/api/expenses/${asking.id}`, { categoryId: null }),
      });
      refresh();
    } catch (e) {
      error((e as Error).message);
    }
  }

  // Month totals by type, biggest first.
  const totals = new Map<string, Slice>();
  for (const e of expenses) {
    const key = String(e.categoryId ?? "none");
    const cat = e.categoryId === null ? null : byId.get(e.categoryId);
    const slice = totals.get(key) ?? { key, name: cat?.name ?? UNCATEGORIZED.name, color: cat?.color ?? UNCATEGORIZED.color, cents: 0 };
    slice.cents += e.amountCents;
    totals.set(key, slice);
  }
  const slices = [...totals.values()].sort((a, b) => b.cents - a.cents);

  return (
    <div className="space-y-6">
      <VoiceBox asking={asking?.id ?? null} onResult={onResult} onError={error} />

      {asking && (
        <div className="card border-amber-300 bg-amber-50 dark:border-amber-700/60 dark:bg-amber-950/30">
          <p className="font-medium">
            ¿De qué tipo es «{asking.concept || "este gasto"}» ({money(asking.amountCents)})?
            {uncategorized.length > 1 && <span className="ml-2 text-sm font-normal text-muted">y {uncategorized.length - 1} más</span>}
          </p>
          <p className="mb-3 text-sm text-muted">Elige uno o dilo («ropa»). Lo recordaré para la próxima vez.</p>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button key={c.id} onClick={() => answer(c.id)} className="btn border border-line bg-card hover:bg-soft">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <Link href={`/?mes=${addMonths(month, -1)}`} className="btn btn-ghost" aria-label="Mes anterior">
          ‹
        </Link>
        <h1 className="text-xl font-semibold capitalize tracking-tight">{monthLabel(month)}</h1>
        <Link href={`/?mes=${addMonths(month, 1)}`} className="btn btn-ghost" aria-label="Mes siguiente">
          ›
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="card">
          <h2 className="mb-4 font-semibold">En qué se va el dinero</h2>
          <SpendingChart slices={slices} />
        </section>
        <section className="card">
          <h2 className="mb-3 flex justify-between font-semibold">
            <span>Gastos</span>
            <span className="tabular text-muted">{expenses.length}</span>
          </h2>
          <ExpenseList
            expenses={expenses}
            categories={categories}
            today={today}
            onChanged={refresh}
            onError={error}
            onDeleted={(e) => {
              show({ tone: "ok", message: `Borrado: ${describe(e)}`, undo: () => restore([e]) });
              refresh();
            }}
          />
        </section>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-5 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg ${
            toast.tone === "error" ? "bg-danger text-white" : "bg-ink text-bg"
          }`}
        >
          <span className="flex-1">{toast.message}</span>
          {toast.undo && (
            <button
              className="rounded-lg px-2 py-1 font-semibold underline-offset-2 hover:underline"
              onClick={async () => {
                const undo = toast.undo!;
                setToast(null);
                try {
                  await undo();
                  refresh();
                } catch (e) {
                  error((e as Error).message);
                }
              }}
            >
              Deshacer
            </button>
          )}
          <button className="px-1 opacity-70 hover:opacity-100" onClick={() => setToast(null)} aria-label="Cerrar">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
