"use client";

import { useEffect, useRef, useState } from "react";
import { drawCarrot, type CarrotMemory } from "@/lib/carrot";
import { dict, type Lang } from "@/lib/i18n";
import { doubleShift, type TapMemory, type VoiceState as State } from "@/lib/voice-level";

/**
 * The talking carrot that rises from the bottom of the page while you dictate.
 *
 * While the page is on screen it listens to /api/voice/events (see voice-bridge.ts): the server follows Handy, so
 * this works whether the dictation was started by Voice Flow's double Shift or by the page itself, and meanwhile it
 * keeps Voice Flow's own bar hidden so the two never overlap. Without Voice Flow, double Shift inside the page starts
 * and stops the dictation. The browser microphone shows the carrot through `announceVoice()`.
 */

type Message = { state: State; level: number; voiceFlow: boolean };

const WIDTH = 168;
const HEIGHT = 200;

/** Lets other components (the browser microphone) show the carrot. */
export function announceVoice(active: boolean) {
  window.dispatchEvent(new CustomEvent("dashboard-voice", { detail: { active } }));
}

export function CarrotVoice({ lang }: { lang: Lang }) {
  const t = dict(lang).carrot;
  const [linkState, setLinkState] = useState<State>("idle");
  const [browserMic, setBrowserMic] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const level = useRef(0);
  const voiceFlow = useRef(true); // Until the server says otherwise, assume Voice Flow handles double Shift.
  const canvas = useRef<HTMLCanvasElement>(null);
  const tag = useRef<HTMLSpanElement>(null);

  const state: State = browserMic ? "recording" : linkState;
  const up = state !== "idle";
  // Keeps drawing while it slides away.
  const [drawing, setDrawing] = useState(false);
  if (up && !drawing) setDrawing(true);

  // The dictation link, only while the page is on screen and only on this computer.
  useEffect(() => {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) return;
    let source: EventSource | null = null;
    const connect = () => {
      if (source || document.visibilityState !== "visible") return;
      source = new EventSource("/api/voice/events");
      source.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data) as Message;
          level.current = m.level;
          voiceFlow.current = m.voiceFlow;
          setLinkState(m.state);
        } catch {}
      };
    };
    const disconnect = () => {
      source?.close();
      source = null;
      setLinkState("idle");
    };
    const onVisibility = () => (document.visibilityState === "visible" ? connect() : disconnect());
    connect();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", connect);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", connect);
      disconnect();
    };
  }, []);

  // Without Voice Flow, double Shift inside the page dictates (Voice Flow already listens for it everywhere).
  useEffect(() => {
    const taps: TapMemory = { last: 0 };
    const onKey = (e: KeyboardEvent) => {
      if (!doubleShift(e.key, e.repeat, performance.now(), taps) || voiceFlow.current) return;
      fetch("/api/voice/toggle", { method: "POST" }).catch(() => {});
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The browser microphone.
  useEffect(() => {
    const on = (e: Event) => setBrowserMic(Boolean((e as CustomEvent<{ active: boolean }>).detail?.active));
    window.addEventListener("dashboard-voice", on);
    return () => window.removeEventListener("dashboard-voice", on);
  }, []);

  // Seconds since the dictation started.
  const recording = state === "recording";
  useEffect(() => {
    if (!recording) return;
    const start = performance.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(Math.floor((performance.now() - start) / 1000)), 250);
    return () => clearInterval(id);
  }, [recording]);

  // Read by the drawing loop, so a change of state does not restart it (the carrot would jump).
  const now = useRef({ state, browserMic });
  useEffect(() => {
    now.current = { state, browserMic };
  });
  const mem = useRef<CarrotMemory>({});

  // Draws every frame while it is visible or leaving.
  useEffect(() => {
    if (!drawing) return;
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    c.width = WIDTH * ratio;
    c.height = HEIGHT * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    let shown = 0;
    let frame = 0;
    const loop = (time: number) => {
      const s = time / 1000;
      const { state, browserMic } = now.current;
      // The browser microphone gives no level: a gentle made-up voice instead.
      const target = browserMic ? 0.35 + 0.2 * Math.sin(s * 8) + 0.1 * Math.sin(s * 17) : state === "recording" ? level.current : 0;
      shown += (target - shown) * 0.35;
      drawCarrot(g, WIDTH, HEIGHT, s, shown, mem.current, document.documentElement.dataset.theme === "dark");
      if (tag.current && state === "recording") tag.current.dataset.speaking = String(shown > 0.12);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [drawing]);

  const clock = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  return (
    <div
      aria-hidden={!up}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && !up) setDrawing(false);
      }}
      className={`carrot-voice pointer-events-none fixed bottom-6 left-1/2 z-40 flex flex-col items-center rounded-[34px] bg-white px-4 pb-3 pt-1 shadow-[0_24px_60px_-18px_rgba(70,45,25,0.45)] ring-1 ring-line ${up ? "" : "carrot-voice-down"}`}
    >
      <canvas ref={canvas} style={{ width: WIDTH, height: HEIGHT }} />
      <span ref={tag} role="status" className="carrot-tag flex items-center gap-2 text-xs font-semibold tabular-nums text-ink" data-speaking="false">
        <span className={`h-2 w-2 rounded-full ${state === "working" ? "animate-pulse bg-accent-strong" : "bg-[#ff8742]"}`} />
        {state === "working" ? (
          t.writing
        ) : (
          <>
            <span className="carrot-listening">{t.listening}</span>
            <span className="carrot-speaking">{t.speaking}</span>
            <span className="text-muted">· {clock}</span>
          </>
        )}
      </span>
    </div>
  );
}
