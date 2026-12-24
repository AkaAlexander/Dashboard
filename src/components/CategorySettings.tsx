"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PALETTE } from "@/lib/categories";
import { api } from "@/lib/client";
import type { Category } from "@/lib/db";

const toList = (s: string) => s.split(/[,\n]/).map((k) => k.trim()).filter(Boolean);

export function CategorySettings({ categories }: { categories: Category[] }) {
  const router = useRouter();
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
    <div className="mt-6 space-y-3">
      {error && <p className="rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger">{error}</p>}
      {categories.map((c) => (
        <CategoryRow key={`${c.id}-${c.name}-${c.color}-${c.keywords.join()}`} category={c} run={run} />
      ))}
      <NewCategory run={run} used={categories.map((c) => c.color)} />
    </div>
  );
}

type Run = (fn: () => Promise<unknown>) => Promise<boolean>;

function CategoryRow({ category, run }: { category: Category; run: Run }) {
  const [name, setName] = useState(category.name);
  const [color, setColor] = useState(category.color);
  const [keywords, setKeywords] = useState(category.keywords.join(", "));
  const dirty = name !== category.name || color !== category.color || keywords !== category.keywords.join(", ");

  return (
    <div className="card !p-4">
      <div className="flex items-center gap-3">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent" aria-label="Color" />
        <input className="input font-medium" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nombre" />
        <button
          className="btn btn-ghost shrink-0 text-danger"
          onClick={() => {
            if (confirm(`¿Borrar el tipo «${category.name}»? Sus gastos se quedan, sin tipo, y te preguntaré de nuevo.`)) {
              run(() => api("DELETE", `/api/categories/${category.id}`));
            }
          }}
        >
          Borrar
        </button>
      </div>
      <label className="label mt-3">Palabras clave</label>
      <textarea className="input min-h-16 text-sm" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Separadas por comas: súper, Mercadona, Lidl…" />
      {dirty && (
        <div className="mt-2 flex justify-end gap-2">
          <button
            className="btn btn-ghost"
            onClick={() => {
              setName(category.name);
              setColor(category.color);
              setKeywords(category.keywords.join(", "));
            }}
          >
            Descartar
          </button>
          <button
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() => run(() => api("PATCH", `/api/categories/${category.id}`, { name, color, keywords: toList(keywords) }))}
          >
            Guardar
          </button>
        </div>
      )}
    </div>
  );
}

function NewCategory({ run, used }: { run: Run; used: string[] }) {
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState("");
  const color = PALETTE.find((p) => !used.includes(p)) ?? PALETTE[0];

  return (
    <form
      className="card !p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(() => api("POST", "/api/categories", { name, color, keywords: toList(keywords) }));
        if (ok) {
          setName("");
          setKeywords("");
        }
      }}
    >
      <p className="mb-2 font-medium">Nuevo tipo</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre (p. ej. Mascotas)" />
        <input className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Palabras clave: veterinario, pienso…" />
        <button className="btn btn-primary shrink-0" disabled={!name.trim()}>
          Añadir
        </button>
      </div>
    </form>
  );
}
