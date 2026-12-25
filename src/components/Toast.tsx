"use client";

import { useEffect, useRef, useState } from "react";
import { dict, type Lang } from "@/lib/i18n";
import { usePresence } from "@/lib/motion";

export type ToastData = { message: string; tone: "ok" | "error"; undo?: () => Promise<unknown> };

/** One message at a time at the bottom; with "Undo" it stays longer. */
export function useToast() {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function show(t: ToastData) {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = setTimeout(() => setToast(null), t.undo ? 8000 : 5000);
  }
  return { toast, show, close: () => setToast(null) };
}

type Props = { lang: Lang; toast: ToastData | null; close: () => void; onUndone: () => void; onError: (message: string) => void };

/** Slides up when it appears and down when it goes; a new message slides in again. */
export function Toast({ lang, toast: current, close, onUndone, onError }: Props) {
  const t = dict(lang).toast;
  // The last message stays on screen while it slides away.
  const last = useRef(current);
  if (current) last.current = current;
  const toast = current ?? last.current;
  const { mounted, leaving } = usePresence(Boolean(current), 220);
  if (!mounted || !toast) return null;
  return (
    <div
      key={toast.message}
      role="status"
      className={`${leaving ? "anim-out" : "anim-in"} fixed inset-x-4 bottom-5 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-full px-5 py-3 text-sm font-medium shadow-[0_12px_40px_-10px_rgba(70,45,25,0.35)] ${
        toast.tone === "error" ? "bg-danger text-[#fff]" : "bg-accent text-accent-ink"
      }`}
    >
      <span className="flex-1">{toast.message}</span>
      {toast.undo && (
        <button
          className="rounded-lg px-2 py-1 font-semibold underline-offset-2 hover:underline"
          onClick={async () => {
            const undo = toast.undo!;
            close();
            try {
              await undo();
              onUndone();
            } catch (e) {
              onError((e as Error).message);
            }
          }}
        >
          {t.undo}
        </button>
      )}
      <button className="px-1 opacity-70 hover:opacity-100" onClick={close} aria-label={t.close}>
        ×
      </button>
    </div>
  );
}
