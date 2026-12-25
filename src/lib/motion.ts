"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** The system's "reduce motion" setting. */
export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Runs a change that redraws much of the page as a cross-fade of the whole page, done on the GPU by
 * the browser (View Transitions): smooth at 60 fps whatever is on screen. `fast` for page, month and
 * language changes; the theme takes the slower default.
 */
export function smooth(update: () => void | Promise<void>, { fast = false } = {}) {
  if (reducedMotion() || !document.startViewTransition) {
    void update();
    return;
  }
  const html = document.documentElement;
  if (fast) html.classList.add("vt-fast");
  const transition = document.startViewTransition(update);
  transition.ready.catch(() => {});
  transition.finished.finally(() => html.classList.remove("vt-fast"));
}

/** `smooth` for a React state change: it must be on screen when the new picture is taken. */
export const smoothState = (update: () => void, opts?: { fast?: boolean }) => smooth(() => flushSync(update), opts);

// A navigation finishes when the new page has rendered: RouteSignal calls navigationDone() then.
let pending: (() => void) | null = null;

export function navigationDone() {
  // The new page is already committed. (No requestAnimationFrame here: the browser pauses frames
  // while it waits for this, so it would never run.)
  pending?.();
  pending = null;
}

/** Goes to another page (or month) with a quick cross-fade. */
export function smoothNavigate(go: () => void) {
  smooth(
    () =>
      new Promise<void>((resolve) => {
        pending?.();
        pending = resolve;
        go();
        // If the page never changes (same address), do not keep the screen frozen.
        setTimeout(() => pending === resolve && navigationDone(), 2000);
      }),
    { fast: true },
  );
}

/** The left click that a link should handle itself (not Ctrl+click, middle click…). */
export const plainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * Keeps something on screen for `ms` after `show` turns false, so it can play its way out.
 * `leaving` is true during that time.
 */
export function usePresence(show: boolean, ms = 240) {
  const [mounted, setMounted] = useState(show);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(timer.current);
    if (show) setMounted(true);
    else if (mounted) timer.current = setTimeout(() => setMounted(false), reducedMotion() ? 0 : ms);
    return () => clearTimeout(timer.current);
  }, [show, mounted, ms]);
  return { mounted: show || mounted, leaving: !show && mounted };
}

/** Plays a short exit before running `action` (deleting, ticking off…), unless motion is reduced. */
export function useLeaving(ms = 260) {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    leaving,
    leave(action: () => void) {
      if (reducedMotion()) return action();
      setLeaving(true);
      timer.current = setTimeout(() => {
        action();
        // If the row is still here (the action failed), bring it back.
        timer.current = setTimeout(() => setLeaving(false), 1500);
      }, ms);
    },
  };
}
