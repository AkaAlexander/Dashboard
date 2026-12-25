"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dict, type Lang } from "@/lib/i18n";
import { plainClick, smoothNavigate } from "@/lib/motion";

const pill = (on: boolean) =>
  `rounded-full px-5 py-2 text-sm font-semibold transition active:scale-[0.96] ${on ? "bg-accent text-accent-ink shadow-sm" : "text-ink/80 hover:bg-white/70"}`;

/** Pill navigation: Tasks, and Finances with its pages in a menu. The current section is in pastel orange. */
export function Nav({ lang }: { lang: Lang }) {
  const path = usePathname();
  const router = useRouter();
  const t = dict(lang).nav;
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const finances = [
    { href: "/", label: t.overview, hint: t.overviewHint },
    { href: "/ajustes", label: t.types, hint: t.typesHint },
  ];
  const inFinances = path === "/" || path.startsWith("/ajustes");

  /** Page changes cross-fade (see motion.ts). */
  const go = (href: string) => (e: React.MouseEvent) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    setOpen(false);
    if (href !== path) smoothNavigate(() => router.push(href));
  };

  // Close the menu on a page change, a click outside or Esc.
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <nav className="relative z-40 flex items-center gap-1 rounded-full border border-white/70 bg-card p-1.5 shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl">
      <Link href="/tareas" onClick={go("/tareas")} className={pill(path.startsWith("/tareas"))}>
        {t.tasks}
      </Link>
      <div ref={menu} className="relative">
        <button onClick={() => setOpen((v) => !v)} className={`${pill(inFinances)} flex items-center gap-1.5`} aria-haspopup="menu" aria-expanded={open}>
          {t.finances}
          <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {/* Always there, so it can fade and grow in and out; inert while closed. */}
        <div
          role="menu"
          inert={!open}
          className={`absolute left-0 top-full mt-3 w-72 origin-top-left rounded-3xl border border-white/80 bg-menu p-1.5 shadow-[0_18px_50px_-14px_rgba(70,45,25,0.35)] backdrop-blur-xl transition-[opacity,transform] duration-200 ${
            open ? "scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-95 opacity-0"
          }`}
        >
          {finances.map((l) => {
            const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} onClick={go(l.href)} role="menuitem" className={`block rounded-2xl px-4 py-2.5 transition active:scale-[0.98] ${on ? "bg-accent-soft" : "hover:bg-white"}`}>
                <span className="block text-sm font-semibold">{l.label}</span>
                <span className="block text-xs text-muted">{l.hint}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
