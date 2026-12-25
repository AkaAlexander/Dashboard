"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { LANG_COOKIE, LANGS, dict, type Lang } from "@/lib/i18n";
import { smooth } from "@/lib/motion";
import { Segmented } from "./Segmented";

/**
 * ES · EN switch. The choice is kept in a cookie for a year, so the server renders the right language.
 * The page cross-fades into the new language once it has rendered.
 */
export function LangSwitch({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const done = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!pending) {
      done.current?.();
      done.current = null;
    }
  }, [pending]);

  return (
    <div className="rounded-full border border-white/70 bg-card p-0.5 shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl">
      <Segmented
        label={dict(lang).nav.language}
        value={lang}
        className="bg-transparent"
        itemClass="px-3.5 py-2 text-xs font-bold uppercase tracking-wide"
        options={LANGS.map((l) => ({ value: l, label: l }))}
        onChange={(l) => {
          document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
          smooth(
            () =>
              new Promise<void>((resolve) => {
                done.current = resolve;
                startTransition(() => router.refresh());
                setTimeout(resolve, 2000);
              }),
            { fast: true },
          );
        }}
      />
    </div>
  );
}
