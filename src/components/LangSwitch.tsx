"use client";

import { useRouter } from "next/navigation";
import { LANG_COOKIE, LANGS, dict, type Lang } from "@/lib/i18n";

/** ES · EN switch. The choice is kept in a cookie for a year, so the server renders the right language. */
export function LangSwitch({ lang }: { lang: Lang }) {
  const router = useRouter();
  return (
    <div
      role="group"
      aria-label={dict(lang).nav.language}
      className="flex items-center gap-1 rounded-full border border-white/70 bg-card p-1.5 shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl"
    >
      {LANGS.map((l) => (
        <button
          key={l}
          aria-pressed={l === lang}
          onClick={() => {
            if (l === lang) return;
            document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
            router.refresh();
          }}
          className={`rounded-full px-3.5 py-2 text-xs font-bold uppercase tracking-wide transition ${l === lang ? "bg-accent text-accent-ink shadow-sm" : "text-ink/70 hover:bg-white/70"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
