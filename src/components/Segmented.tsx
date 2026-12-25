"use client";

import type { ReactNode } from "react";

export type SegmentedOption<T extends string> = {
  value: T;
  label: ReactNode;
  /** Classes for the sliding pill when this option is chosen. */
  on?: string;
  /** Text classes for this option when chosen. */
  text?: string;
  aria?: string;
  title?: string;
};

type Props<T extends string> = {
  options: SegmentedOption<T>[];
  value: T | null;
  /** Without it the control only shows where you are (the Pomodoro phases). */
  onChange?: (value: T) => void;
  label: string;
  tabs?: boolean;
  className?: string;
  itemClass?: string;
};

/**
 * A pill switch whose highlight slides to the chosen option (a transform, so it stays at 60 fps).
 * The options share the width equally.
 */
export function Segmented<T extends string>({ options, value, onChange, label, tabs, className = "bg-white/60", itemClass = "py-2 text-sm font-semibold" }: Props<T>) {
  const n = options.length;
  const index = options.findIndex((o) => o.value === value);
  const active = options[index];
  return (
    <div role={onChange ? (tabs ? "tablist" : "radiogroup") : undefined} aria-label={label} className={`relative grid rounded-full p-1 ${className}`} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      <span
        aria-hidden
        className={`absolute inset-y-1 left-1 rounded-full shadow-sm transition-[transform,background-color,opacity] duration-300 ease-[var(--ease-out)] ${active?.on ?? "bg-accent"} ${index < 0 ? "opacity-0" : ""}`}
        style={{ width: `calc((100% - 0.5rem) / ${n})`, transform: `translateX(${Math.max(0, index) * 100}%)` }}
      />
      {options.map((o) => {
        const chosen = o.value === value;
        const look = `relative z-10 rounded-full text-center transition-colors duration-300 ${itemClass} ${chosen ? (o.text ?? "text-accent-ink") : "text-muted"}`;
        return onChange ? (
          <button
            key={o.value}
            type="button"
            role={tabs ? "tab" : "radio"}
            aria-checked={tabs ? undefined : chosen}
            aria-selected={tabs ? chosen : undefined}
            aria-label={o.aria}
            title={o.title}
            onClick={() => !chosen && onChange(o.value)}
            className={`${look} ${chosen ? "" : "hover:text-ink"} active:scale-[0.96]`}
          >
            {o.label}
          </button>
        ) : (
          <span key={o.value} className={look}>
            {o.label}
          </span>
        );
      })}
    </div>
  );
}
