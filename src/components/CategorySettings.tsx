"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { KINDS, PALETTE, categoryName, type Kind } from "@/lib/categories";
import { api } from "@/lib/client";
import type { Category } from "@/lib/db";
import { dict, type Dict, type Lang } from "@/lib/i18n";

const toList = (s: string) => s.split(/[,\n]/).map((k) => k.trim()).filter(Boolean);

export function CategorySettings({ categories, lang }: { categories: Category[]; lang: Lang }) {
  const router = useRouter();
  const t = dict(lang);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      router.refresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  return (
    <div className="mt-6 space-y-10">
      {error && <p className="anim-in rounded-2xl bg-danger/10 px-4 py-2 text-sm text-danger">{error}</p>}
      {KINDS.map((kind) => (
        <section key={kind} className="space-y-3">
          <h2 className="text-xl font-bold tracking-tight">{kind === "income" ? t.types.incomeSection : t.types.expenseSection}</h2>
          {kind === "income" && <p className="-mt-1 text-sm text-muted">{t.types.incomeIntro}</p>}
          {categories
            .filter((c) => c.kind === kind)
            .map((c) => (
              <CategoryRow key={`${c.id}-${c.name}-${c.color}-${c.keywords.join()}-${lang}`} category={c} label={categoryName(c.name, lang)} t={t} run={run} />
            ))}
          <NewCategory kind={kind} run={run} t={t} used={categories.map((c) => c.color)} />
        </section>
      ))}
    </div>
  );
}

type Run = (fn: () => Promise<unknown>) => Promise<boolean>;

/** `label`: the name as shown in the chosen language. It is only saved if you change it. */
function CategoryRow({ category, label, t, run }: { category: Category; label: string; t: Dict; run: Run }) {
  const [name, setName] = useState(label);
  const [color, setColor] = useState(category.color);
  const [keywords, setKeywords] = useState(category.keywords.join(", "));
  const dirty = name !== label || color !== category.color || keywords !== category.keywords.join(", ");

  return (
    <div className="card anim-in !p-4">
      <div className="flex items-center gap-3">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent" aria-label={t.types.color} />
        <input className="input font-semibold" value={name} onChange={(e) => setName(e.target.value)} aria-label={t.types.name} />
        <button
          className="btn btn-ghost shrink-0 !text-danger"
          onClick={() => {
            if (confirm(t.types.confirmDelete(label))) run(() => api("DELETE", `/api/categories/${category.id}`));
          }}
        >
          {t.types.delete}
        </button>
      </div>
      <label className="label mt-3">{t.types.keywords}</label>
      <textarea className="input min-h-16 text-sm" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder={t.types.keywordsPlaceholder} />
      {dirty && (
        <div className="anim-in mt-2 flex justify-end gap-2">
          <button
            className="btn btn-ghost"
            onClick={() => {
              setName(label);
              setColor(category.color);
              setKeywords(category.keywords.join(", "));
            }}
          >
            {t.types.discard}
          </button>
          <button
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() =>
              run(() =>
                api("PATCH", `/api/categories/${category.id}`, {
                  ...(name !== label && { name }),
                  color,
                  keywords: toList(keywords),
                }),
              )
            }
          >
            {t.types.save}
          </button>
        </div>
      )}
    </div>
  );
}

function NewCategory({ kind, run, t, used }: { kind: Kind; run: Run; t: Dict; used: string[] }) {
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState("");
  const color = PALETTE.find((p) => !used.includes(p)) ?? PALETTE[0];

  return (
    <form
      className="card !p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(() => api("POST", "/api/categories", { name, color, keywords: toList(keywords), kind }));
        if (ok) {
          setName("");
          setKeywords("");
        }
      }}
    >
      <p className="mb-2 font-semibold">{t.types.new}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "income" ? t.types.namePlaceholderIncome : t.types.namePlaceholder} />
        <input className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder={kind === "income" ? t.types.newKeywordsPlaceholderIncome : t.types.newKeywordsPlaceholder} />
        <button className="btn btn-primary shrink-0" disabled={!name.trim()}>
          {t.types.add}
        </button>
      </div>
    </form>
  );
}
