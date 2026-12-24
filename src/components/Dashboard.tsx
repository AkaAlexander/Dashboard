"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { UNCATEGORIZED, UNCATEGORIZED_NAME, categoryName } from "@/lib/categories";
import { api } from "@/lib/client";
import type { Category, Expense } from "@/lib/db";
import { dict, type Lang } from "@/lib/i18n";
import type { SayResult } from "@/lib/say";
import { addMonths, money as format, monthLabel } from "@/lib/text";
import { CategoryBar } from "./CategoryBar";
import { ExpenseList } from "./ExpenseList";
import { QuickAdd } from "./QuickAdd";
import { SpendingChart, type Slice } from "./SpendingChart";
import { VoiceBox } from "./VoiceBox";

type Props = { lang: Lang; month: string; today: string; categories: Category[]; expenses: Expense[]; uncategorized: Expense[] };
type Toast = { message: string; tone: "ok" | "error"; undo?: () => Promise<unknown> };

export function Dashboard({ lang, month, today, categories: stored, expenses, uncategorized }: Props) {
  const router = useRouter();
  const t = dict(lang);
  const money = (cents: number) => format(cents, lang);
  // Built-in types are shown in the chosen language.
  const categories = stored.map((c) => ({ ...c, name: categoryName(c.name, lang) }));
  const noType = UNCATEGORIZED_NAME[lang];
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const nameOf = (id: number | null) => (id === null ? noType : (byId.get(id)?.name ?? noType));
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
              ? t.toast.added(money(first.amountCents), nameOf(first.categoryId))
              : t.toast.addedMany(r.expenses.length, money(total)),
          undo: () => Promise.all(r.expenses.map((e) => api("DELETE", `/api/expenses/${e.id}`))),
        });
        break;
      }
      case "deleted":
        show({
          tone: "ok",
          message: r.expenses.length === 1 ? t.toast.deleted(describe(r.expenses[0])) : t.toast.deletedMany(r.expenses.length),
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
        const learned = r.kind === "answered" && r.learned ? t.toast.learned(r.learned) : "";
        show({
          tone: "ok",
          message: `${r.kind === "answered" ? t.toast.filed : t.toast.changed}: ${after.concept || nameOf(after.categoryId)} · ${parts.join(", ")}${learned}`,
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
        message: `${t.toast.filedIn(nameOf(categoryId))}${learned ? t.toast.learned(learned) : ""}`,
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
    const slice = totals.get(key) ?? { key, name: cat?.name ?? noType, color: cat?.color ?? UNCATEGORIZED.color, cents: 0 };
    slice.cents += e.amountCents;
    totals.set(key, slice);
  }
  const slices = [...totals.values()].sort((a, b) => b.cents - a.cents);

  const total = slices.reduce((sum, x) => sum + x.cents, 0);
  const daysSoFar = month === today.slice(0, 7) ? Number(today.slice(8)) : new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const perDay = expenses.length ? Math.round(total / Math.max(1, daysSoFar)) : 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href={`/?mes=${addMonths(month, -1)}`} className="btn-round" aria-label={t.month.prev}>
          ‹
        </Link>
        <h1 className="text-3xl font-bold capitalize tracking-tight">{monthLabel(month, lang)}</h1>
        <Link href={`/?mes=${addMonths(month, 1)}`} className="btn-round" aria-label={t.month.next}>
          ›
        </Link>
      </div>

      <section className="card grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,2fr)] lg:items-center">
        <div>
          <p className="text-sm font-medium text-muted">{t.summary.spent}</p>
          <p className="tabular mt-1 text-5xl font-extrabold tracking-tight sm:text-6xl">{money(total)}</p>
          <p className="mt-2 text-sm text-muted">
            {t.summary.count(expenses.length)}
            {perDay > 0 && ` · ${t.summary.perDay(money(perDay))}`}
          </p>
        </div>
        <div className="space-y-4">
          {slices.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {slices.slice(0, 4).map((s) => (
                <div key={s.key} className="rounded-2xl border border-white/80 bg-soft px-4 py-3">
                  <p className="flex items-center gap-1.5 truncate text-xs font-medium text-muted">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                    {s.name}
                  </p>
                  <p className="tabular mt-0.5 text-lg font-bold">{money(s.cents)}</p>
                </div>
              ))}
            </div>
          )}
          <CategoryBar lang={lang} slices={slices} />
        </div>
      </section>

      {asking && (
        <div className="card !border-accent/60 !bg-accent-soft/80">
          <p className="font-semibold">
            {t.ask.title(asking.concept || t.ask.thisOne, money(asking.amountCents))}
            {uncategorized.length > 1 && <span className="ml-2 text-sm font-normal text-muted">{t.ask.more(uncategorized.length - 1)}</span>}
          </p>
          <p className="mb-3 text-sm text-muted">{t.ask.hint}</p>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button key={c.id} onClick={() => answer(c.id)} className="chip">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <section className="card">
          <h2 className="mb-4 text-xl font-bold tracking-tight">{t.add.title}</h2>
          <VoiceBox lang={lang} asking={asking?.id ?? null} onResult={onResult} onError={error} />
          <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-muted">
            <span className="h-px flex-1 bg-line" />
            {t.add.byHand}
            <span className="h-px flex-1 bg-line" />
          </div>
          <QuickAdd
            lang={lang}
            categories={categories}
            onError={error}
            onAdded={(ids, cents, categoryId) => {
              show({
                tone: "ok",
                message: t.toast.added(money(cents), nameOf(categoryId)),
                undo: () => Promise.all(ids.map((x) => api("DELETE", `/api/expenses/${x}`))),
              });
              refresh();
            }}
          />
        </section>

        <section className="card">
          <h2 className="mb-3 flex items-baseline justify-between text-xl font-bold tracking-tight">
            <span>{t.list.title}</span>
            <span className="tabular text-sm font-medium text-muted">
              {expenses.length} · {money(total)}
            </span>
          </h2>
          <ExpenseList
            lang={lang}
            expenses={expenses}
            categories={categories}
            today={today}
            onChanged={refresh}
            onError={error}
            onDeleted={(e) => {
              show({ tone: "ok", message: t.toast.deleted(describe(e)), undo: () => restore([e]) });
              refresh();
            }}
          />
        </section>

        <section className="card">
          <h2 className="mb-4 text-xl font-bold tracking-tight">{t.chart.title}</h2>
          <SpendingChart lang={lang} slices={slices} />
        </section>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-5 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-full px-5 py-3 text-sm font-medium shadow-[0_12px_40px_-10px_rgba(70,45,25,0.35)] ${
            toast.tone === "error" ? "bg-danger text-white" : "bg-accent text-accent-ink"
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
              {t.toast.undo}
            </button>
          )}
          <button className="px-1 opacity-70 hover:opacity-100" onClick={() => setToast(null)} aria-label={t.toast.close}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
