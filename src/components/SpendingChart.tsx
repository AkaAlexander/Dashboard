"use client";

import { useState } from "react";
import { dict, type Lang } from "@/lib/i18n";
import { money } from "@/lib/text";

export type Slice = { key: string; name: string; color: string; cents: number };

/** Donut chart of the month by type, with the total in the middle and a legend with percentages. */
export function SpendingChart({ slices, lang }: { slices: Slice[]; lang: Lang }) {
  const t = dict(lang).chart;
  const [hover, setHover] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.cents, 0);
  const R = 70;
  const C = 2 * Math.PI * R;
  const active = slices.find((s) => s.key === hover);
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start lg:flex-col lg:items-center">
      <svg viewBox="0 0 180 180" className="h-44 w-44 shrink-0" role="img" aria-label={t.aria}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="26" />
        <g transform="rotate(-90 90 90)">
          {slices.map((s) => {
            const len = (s.cents / total) * C;
            const gap = slices.length > 1 ? Math.min(1.5, len / 4) : 0;
            const el = (
              <circle
                key={s.key}
                cx="90"
                cy="90"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth={hover === s.key ? 30 : 26}
                strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                strokeDashoffset={-offset}
                opacity={hover && hover !== s.key ? 0.35 : 1}
                onMouseEnter={() => setHover(s.key)}
                onMouseLeave={() => setHover(null)}
                className="cursor-default transition-all duration-200"
              />
            );
            offset += len;
            return el;
          })}
        </g>
        <text x="90" y="84" textAnchor="middle" className="fill-muted text-[10px]">
          {active ? active.name : total ? t.total : t.none}
        </text>
        <text x="90" y="104" textAnchor="middle" className="tabular fill-ink text-[17px] font-semibold">
          {money(active ? active.cents : total, lang)}
        </text>
      </svg>

      <ul className="w-full space-y-1">
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setHover(s.key)}
            onMouseLeave={() => setHover(null)}
            className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition ${hover === s.key ? "bg-white/70" : ""}`}
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.name}</span>
            <span className="tabular shrink-0 text-muted">{Math.round((s.cents / total) * 100)}
              {lang === "es" ? " %" : "%"}
            </span>
            <span className="tabular shrink-0 whitespace-nowrap text-right font-medium">{money(s.cents, lang)}</span>
          </li>
        ))}
        {!slices.length && <li className="px-2 text-sm text-muted">{t.empty}</li>}
      </ul>
    </div>
  );
}
