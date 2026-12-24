import type { Lang } from "@/lib/i18n";
import { money } from "@/lib/text";
import type { Slice } from "./SpendingChart";

/** One horizontal bar split by type, with its legend underneath. */
export function CategoryBar({ slices, lang }: { slices: Slice[]; lang: Lang }) {
  const total = slices.reduce((s, x) => s + x.cents, 0);
  return (
    <div>
      <div className="flex h-9 w-full gap-1 overflow-hidden rounded-xl bg-white/60 p-1">
        {total ? (
          slices.map((s) => (
            <div key={s.key} title={`${s.name}: ${money(s.cents, lang)}`} className="h-full min-w-2 rounded-lg" style={{ background: s.color, flexGrow: s.cents }} />
          ))
        ) : (
          <div className="h-full w-full rounded-lg bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgba(0,0,0,0.05)_6px_12px)]" />
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color }} />
            <span className="text-muted">{s.name}</span>
            <span className="tabular font-semibold">{money(s.cents, lang)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
