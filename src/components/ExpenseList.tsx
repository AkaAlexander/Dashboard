"use client";

import { useState } from "react";
import { UNCATEGORIZED, UNCATEGORIZED_NAME } from "@/lib/categories";
import { api, parseCents } from "@/lib/client";
import type { Category, Expense } from "@/lib/db";
import { dict, type Lang } from "@/lib/i18n";
import { useLeaving } from "@/lib/motion";
import { dayLabel, money } from "@/lib/text";

type Props = {
  lang: Lang;
  expenses: Expense[];
  categories: Category[];
  today: string;
  onDeleted: (e: Expense) => void;
  onChanged: () => void;
  onError: (message: string) => void;
};

/** The month's expenses and income by day. Tap one to edit it, for when the voice gets something wrong. */
export function ExpenseList({ lang, expenses, categories, today, onDeleted, onChanged, onError }: Props) {
  const t = dict(lang);
  const noType = { name: UNCATEGORIZED_NAME[lang], color: UNCATEGORIZED.color };
  const [editing, setEditing] = useState<number | null>(null);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const days = [...new Set(expenses.map((e) => e.date))];

  if (!expenses.length) return <p className="py-6 text-center text-sm text-muted">{t.list.empty}</p>;

  return (
    <div className="-mr-2 space-y-5 pr-2 lg:max-h-[620px] lg:overflow-y-auto">
      {days.map((day) => {
        const items = expenses.filter((e) => e.date === day);
        const sum = (kind: Expense["kind"]) => items.filter((e) => e.kind === kind).reduce((s, e) => s + e.amountCents, 0);
        const [spent, earned] = [sum("expense"), sum("income")];
        return (
          <section key={day}>
            <h3 className="mb-1 flex justify-between gap-2 px-2 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>{dayLabel(day, today, lang)}</span>
              <span className="tabular space-x-2">
                {earned > 0 && <span className="text-gain">+{money(earned, lang)}</span>}
                {spent > 0 && <span>{money(spent, lang)}</span>}
              </span>
            </h3>
            <ul className="divide-y divide-line">
              {items.map((e) => {
                const cat = e.categoryId === null ? null : byId.get(e.categoryId);
                const look = cat ?? noType;
                return editing === e.id ? (
                  <EditRow
                    key={e.id}
                    lang={lang}
                    expense={e}
                    categories={categories}
                    onDone={(changed) => {
                      setEditing(null);
                      if (changed) onChanged();
                    }}
                    onError={onError}
                  />
                ) : (
                  <Row key={e.id} lang={lang} expense={e} name={look.name} color={look.color} onEdit={() => setEditing(e.id)} onDeleted={onDeleted} onError={onError} />
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** One entry; it rises in when added and slides away when deleted. */
function Row({ lang, expense: e, name, color, onEdit, onDeleted, onError }: { lang: Lang; expense: Expense; name: string; color: string; onEdit: () => void; onDeleted: (e: Expense) => void; onError: (message: string) => void }) {
  const t = dict(lang);
  const { leaving, leave } = useLeaving();
  return (
    <li className="row-collapse anim-in" data-leaving={leaving}>
      <div className="group flex items-center gap-3 px-2 py-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <button onClick={onEdit} className="min-w-0 flex-1 text-left" title={e.said ? t.list.said(e.said) : undefined}>
          <span className="block truncate font-medium">{e.concept || name}</span>
          <span className="block text-xs text-muted">{name}</span>
        </button>
        <span className={`tabular font-semibold ${e.kind === "income" ? "text-gain" : ""}`}>
          {e.kind === "income" && "+"}
          {money(e.amountCents, lang)}
        </span>
        <button
          onClick={() =>
            leave(async () => {
              try {
                await api("DELETE", `/api/expenses/${e.id}`);
                onDeleted(e);
              } catch (err) {
                onError((err as Error).message);
              }
            })
          }
          className="rounded-md px-1.5 text-lg leading-none text-muted opacity-60 transition hover:text-danger active:scale-90 group-hover:opacity-100"
          aria-label={`${t.list.delete} ${e.concept}`}
        >
          ×
        </button>
      </div>
    </li>
  );
}

function EditRow({
  lang,
  expense,
  categories,
  onDone,
  onError,
}: {
  lang: Lang;
  expense: Expense;
  categories: Category[];
  onDone: (changed: boolean) => void;
  onError: (message: string) => void;
}) {
  const t = dict(lang).form;
  const fixed = (expense.amountCents / 100).toFixed(2);
  const [amount, setAmount] = useState(lang === "es" ? fixed.replace(".", ",") : fixed);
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
    <li className="anim-in space-y-2 rounded-2xl bg-white/70 p-3">
      <div className="grid grid-cols-2 gap-2">
        <input className="input tabular" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={t.amount} inputMode="decimal" autoFocus />
        <input className="input" value={concept} onChange={(e) => setConcept(e.target.value)} aria-label={t.concept} />
        <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t.type}>
          <option value="">{UNCATEGORIZED_NAME[lang]}</option>
          {/* Choosing a type of the other group turns an expense into income, or back. */}
          {(["expense", "income"] as const).map((k) => (
            <optgroup key={k} label={k === "income" ? t.income : t.expense}>
              {categories
                .filter((c) => c.kind === k)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t.date} />
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={() => onDone(false)}>
          {t.cancel}
        </button>
        <button className="btn btn-primary" onClick={save} disabled={!cents}>
          {t.save}
        </button>
      </div>
    </li>
  );
}
