"use client";

import { useState } from "react";
import { UNCATEGORIZED } from "@/lib/categories";
import { api, parseCents } from "@/lib/client";
import type { Category, Expense } from "@/lib/db";
import { dayLabel, money } from "@/lib/text";

type Props = {
  expenses: Expense[];
  categories: Category[];
  today: string;
  onDeleted: (e: Expense) => void;
  onChanged: () => void;
  onError: (message: string) => void;
};

/** The month's expenses by day. Tap one to edit it, for when the voice gets something wrong. */
export function ExpenseList({ expenses, categories, today, onDeleted, onChanged, onError }: Props) {
  const [editing, setEditing] = useState<number | null>(null);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const days = [...new Set(expenses.map((e) => e.date))];

  if (!expenses.length) return <p className="py-6 text-center text-sm text-muted">No hay gastos este mes.</p>;

  return (
    <div className="-mr-2 space-y-5 pr-2 lg:max-h-[620px] lg:overflow-y-auto">
      {days.map((day) => {
        const items = expenses.filter((e) => e.date === day);
        return (
          <section key={day}>
            <h3 className="mb-1 flex justify-between px-2 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>{dayLabel(day, today)}</span>
              <span className="tabular">{money(items.reduce((s, e) => s + e.amountCents, 0))}</span>
            </h3>
            <ul className="divide-y divide-line">
              {items.map((e) => {
                const cat = e.categoryId === null ? null : byId.get(e.categoryId);
                const look = cat ?? UNCATEGORIZED;
                return editing === e.id ? (
                  <EditRow
                    key={e.id}
                    expense={e}
                    categories={categories}
                    onDone={(changed) => {
                      setEditing(null);
                      if (changed) onChanged();
                    }}
                    onError={onError}
                  />
                ) : (
                  <li key={e.id} className="group flex items-center gap-3 px-2 py-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: look.color }} />
                    <button onClick={() => setEditing(e.id)} className="min-w-0 flex-1 text-left" title={e.said ? `Dicho: «${e.said}»` : undefined}>
                      <span className="block truncate font-medium">{e.concept || look.name}</span>
                      <span className="block text-xs text-muted">{look.name}</span>
                    </button>
                    <span className="tabular font-semibold">{money(e.amountCents)}</span>
                    <button
                      onClick={async () => {
                        try {
                          await api("DELETE", `/api/expenses/${e.id}`);
                          onDeleted(e);
                        } catch (err) {
                          onError((err as Error).message);
                        }
                      }}
                      className="rounded-md px-1.5 text-lg leading-none text-muted opacity-60 transition hover:text-danger group-hover:opacity-100"
                      aria-label={`Borrar ${e.concept}`}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function EditRow({
  expense,
  categories,
  onDone,
  onError,
}: {
  expense: Expense;
  categories: Category[];
  onDone: (changed: boolean) => void;
  onError: (message: string) => void;
}) {
  const [amount, setAmount] = useState((expense.amountCents / 100).toFixed(2).replace(".", ","));
  const [concept, setConcept] = useState(expense.concept);
  const [categoryId, setCategoryId] = useState(expense.categoryId === null ? "" : String(expense.categoryId));
  const [date, setDate] = useState(expense.date);
  const cents = parseCents(amount);

  async function save() {
    if (!cents) return;
    try {
      await api("PATCH", `/api/expenses/${expense.id}`, {
        amountCents: cents,
        concept,
        categoryId: categoryId ? Number(categoryId) : null,
        date,
      });
      onDone(true);
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <li className="space-y-2 rounded-2xl bg-white/70 p-3">
      <div className="grid grid-cols-2 gap-2">
        <input className="input tabular" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Cantidad" inputMode="decimal" autoFocus />
        <input className="input" value={concept} onChange={(e) => setConcept(e.target.value)} aria-label="Concepto" />
        <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Tipo">
          <option value="">{UNCATEGORIZED.name}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Fecha" />
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={() => onDone(false)}>
          Cancelar
        </button>
        <button className="btn btn-primary" onClick={save} disabled={!cents}>
          Guardar
        </button>
      </div>
    </li>
  );
}
