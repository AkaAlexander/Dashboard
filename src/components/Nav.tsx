"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Gastos" },
  { href: "/ajustes", label: "Tipos" },
];

/** Pill navigation; the current page is highlighted in pastel orange. */
export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex items-center gap-1 rounded-full border border-white/70 bg-card p-1.5 shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl">
      {LINKS.map((l) => {
        const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${on ? "bg-accent text-accent-ink shadow-sm" : "text-ink/80 hover:bg-white/70"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
