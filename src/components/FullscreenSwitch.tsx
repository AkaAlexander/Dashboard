"use client";

import { useEffect, useRef, useState } from "react";
import { dict, type Lang } from "@/lib/i18n";

const KEY = "dashboard-fullscreen";

/**
 * Full screen for the Dashboard alone: the whole page fills the screen, header and navigation included, so you keep
 * moving between pages (they change without reloading, so it stays full screen). Only this browser window is
 * affected: Alt+Tab to another app shows it as normal, and coming back finds the Dashboard still full screen.
 *
 * Esc (the browser's own key) or the button leaves it. The choice is remembered: after a reload the browser needs a
 * click or a key first, so the first one brings full screen back.
 */
export function FullscreenSwitch({ lang }: { lang: Lang }) {
  const t = dict(lang).nav;
  const [full, setFull] = useState(false);
  const [supported, setSupported] = useState(false);
  // Whether the current full screen is ours (the focus mode of the timers uses it too).
  const ours = useRef(false);

  useEffect(() => {
    setSupported(Boolean(document.documentElement.requestFullscreen) && document.fullscreenEnabled);
    const onChange = () => {
      const now = Boolean(document.fullscreenElement);
      if (!now && ours.current) {
        // Left with Esc or the button: remember it.
        ours.current = false;
        localStorage.setItem(KEY, "0");
      }
      setFull(now && ours.current);
    };
    document.addEventListener("fullscreenchange", onChange);

    // Back after a reload: the browser only allows it on a click or key press, so wait for the first one.
    const restore = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key === "Escape") return;
      stopWaiting();
      if (localStorage.getItem(KEY) === "1" && !document.fullscreenElement) enter();
    };
    const stopWaiting = () => {
      window.removeEventListener("pointerdown", restore, true);
      window.removeEventListener("keydown", restore, true);
    };
    if (localStorage.getItem(KEY) === "1") {
      window.addEventListener("pointerdown", restore, true);
      window.addEventListener("keydown", restore, true);
    }
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      stopWaiting();
    };
  }, []);

  function enter() {
    ours.current = true;
    document.documentElement
      .requestFullscreen({ navigationUI: "hide" })
      .then(() => {
        localStorage.setItem(KEY, "1");
        setFull(true);
      })
      .catch(() => {
        ours.current = false;
      });
  }

  function toggle() {
    if (full) document.exitFullscreen().catch(() => {});
    else if (!document.fullscreenElement) enter();
  }

  if (!supported) return null;
  const label = full ? t.exitFullscreen : t.fullscreen;
  return (
    <button
      onClick={toggle}
      aria-label={label}
      aria-pressed={full}
      title={label}
      className="anim-fade-in grid h-[46px] w-[46px] place-items-center overflow-hidden rounded-full border border-white/70 bg-card text-ink shadow-[0_10px_40px_-12px_rgba(70,45,25,0.14)] backdrop-blur-xl transition hover:text-accent-strong active:scale-[0.93]"
    >
      {/* The key re-mounts the icon, so it pops in each time. */}
      <span key={String(full)} className="anim-pop grid place-items-center">
        {full ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        )}
      </span>
    </button>
  );
}
