"use client";

import { useState } from "react";
import { api, parseCents } from "@/lib/client";
import type { Category } from "@/lib/db";
import { isoDate } from "@/lib/text";

type Props = { categories: Category[]; onAdded: (ids: number[], cents: number, categoryId: number | null) => void; onError: (m: string) => void };

/** Adding by hand, for when talking is not an option: amount, what for, date and a type chip. */
export function QuickAdd({ categories, onAdded, onError }: Props) {
  const [amount, setAmount] = useState("");
  const [concept, setConcept] = useState("");
  const [date, setDate] = useState(() => isoDate(new Date()));
  const [categoryId, setCategoryId] = useState<number | null>(categories[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const cents = parseCents(amount);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!cents || busy) return;
    setBusy(true);
    try {
      const name = categories.find((c) => c.id === categoryId)?.name ?? "";
      const { expenses } = await api<{ expenses: { id: number }[] }>("POST", "/api/expenses", {
        items: [{ amountCents: cents, categoryId, concept: concept.trim() || name, date }],
      });
      onAdded(expenses.map((x) => x.id), cents, categoryId);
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
      <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
        <input className="input tabular" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00 €" inputMode="decimal" aria-label="Cantidad" />
        <input className="input" value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="Concepto" aria-label="Concepto" />
      </div>
      <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Fecha" />
      <div className="flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button type="button" key={c.id} onClick={() => setCategoryId(c.id)} className={`chip ${categoryId === c.id ? "chip-on" : ""}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
            {c.name}
          </button>
        ))}
      </div>
      <button className="btn btn-primary w-full !py-3 text-base" disabled={!cents || busy}>
        Añadir gasto
      </button>
    </form>
  );
}
