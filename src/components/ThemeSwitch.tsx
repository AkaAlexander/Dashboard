"use client";

import { useState } from "react";
import { THEME_COOKIE, dict, type Lang, type Theme } from "@/lib/i18n";
import { reducedMotion, smoothState } from "@/lib/motion";

function apply(next: Theme) {
  document.documentElement.dataset.theme = next;
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#171312" : "#f2eeeb");
}

/**
 * Light / dark, with a cross-fade of the whole page. The browser fades a picture of the old page into
 * the new one on the GPU (View Transitions), which stays smooth at 60 fps even with the frosted
 * cards; browsers without it fade the colours instead. The cookie keeps the choice, so the next page
 * renders in it straight away.
 */
export function ThemeSwitch({ lang, theme: initial }: { lang: Lang; theme: Theme }) {
  const t = dict(lang).nav;
  const [theme, setTheme] = useState(initial);
  const dark = theme === "dark";
  const label = dark ? t.light : t.dark;

  function toggle() {
    const next: Theme = dark ? "light" : "dark";
    const change = () => {
      apply(next);
      setTheme(next);
    };
    if (!reducedMotion() && !document.startViewTransition) {
      // Fallback: every colour fades for a moment.
      const html = document.documentElement;
      html.classList.add("theme-fade");
      change();
      setTimeout(() => html.classList.remove("theme-fade"), 700);
      return;
    }
    smoothState(change);
  }

  return (
    <button
      onClick={toggle}
      aria-label={label}
      aria-pressed={dark}
      title={label}
      className="grid h-[46px] w-[46px] place-items-center overflow-hidden rounded-full border border-white/70 bg-card text-ink shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl transition hover:text-accent-strong active:scale-[0.93]"
    >
      {/* The key re-mounts the icon, so it spins in each time. */}
      <span key={theme} className="theme-icon grid place-items-center">
        {dark ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
          </svg>
        )}
      </span>
    </button>
  );
}
