"use client";

import { useState } from "react";
import type { Kind } from "@/lib/categories";
import { api, parseCents } from "@/lib/client";
import type { Category } from "@/lib/db";
import { dict, type Lang } from "@/lib/i18n";
import { isoDate } from "@/lib/text";

type Props = {
  lang: Lang;
  categories: Category[];
  onAdded: (ids: number[], cents: number, categoryId: number | null, kind: Kind) => void;
  onError: (m: string) => void;
};

/** Adding by hand, for when talking is not an option: expense or income, amount, what for, date and a type chip. */
export function QuickAdd({ lang, categories: all, onAdded, onError }: Props) {
  const t = dict(lang).form;
  const [kind, setKind] = useState<Kind>("expense");
  const categories = all.filter((c) => c.kind === kind);
  const [amount, setAmount] = useState("");
  const [concept, setConcept] = useState("");
  const [date, setDate] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState<number | null>(() => all.find((c) => c.kind === "expense")?.id ?? null);
  const [busy, setBusy] = useState(false);
  const cents = parseCents(amount);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!cents || busy) return;
    setBusy(true);
    try {
      const name = categories.find((c) => c.id === categoryId)?.name ?? "";
      const { expenses } = await api<{ expenses: { id: number }[] }>("POST", "/api/expenses", {
        items: [{ kind, amountCents: cents, categoryId, concept: concept.trim() || name, date }],
      });
      onAdded(expenses.map((x) => x.id), cents, categoryId, kind);
      setAmount("");
      setConcept("");
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-full bg-white/60 p-1" role="radiogroup" aria-label={t.kind}>
        {(["expense", "income"] as const).map((k) => (
          <button
            type="button"
            key={k}
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k);
              setCategoryId(all.find((c) => c.kind === k)?.id ?? null);
            }}
            className={`rounded-full py-2 text-sm font-semibold transition ${
              kind === k ? (k === "income" ? "bg-gain-soft text-gain shadow-sm" : "bg-accent text-accent-ink shadow-sm") : "text-muted hover:text-ink"
            }`}
          >
            {k === "income" ? t.income : t.expense}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
        <input className="input tabular" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t.amountPlaceholder} inputMode="decimal" aria-label={t.amount} />
        <input className="input" value={concept} onChange={(e) => setConcept(e.target.value)} placeholder={t.concept} aria-label={t.concept} />
      </div>
      <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t.date} />
      <div className="flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button type="button" key={c.id} onClick={() => setCategoryId(c.id)} className={`chip ${categoryId === c.id ? "chip-on" : ""}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
            {c.name}
          </button>
        ))}
      </div>
      <button className="btn btn-primary w-full !py-3 text-base" disabled={!cents || busy}>
        {kind === "income" ? t.addIncome : t.add}
      </button>
    </form>
  );
}
