"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { SayResult } from "@/lib/say";
import { isoDate } from "@/lib/text";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecognitionCtor = new () => Recognition;
declare global {
  interface Window {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  }
}

type Props = {
  /** Expense whose category is being asked: saying just "ropa" answers it. */
  asking: number | null;
  onResult: (r: SayResult) => void;
  onError: (message: string) => void;
};

/**
 * One text box that is always ready: Voice Flow pastes the dictation here (Ctrl+V) and it is processed
 * at once. You can also type and press Enter, or use the browser's microphone (on the phone).
 */
export function VoiceBox({ asking, onResult, onError }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const recognition = useRef<Recognition | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [canListen, setCanListen] = useState(false);

  useEffect(() => {
    setCanListen(Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition));
    // Keep the focus here so a dictation always lands in the box, unless you are editing something else.
    const refocus = () => {
      const active = document.activeElement;
      if (!active || active === document.body) input.current?.focus();
    };
    window.addEventListener("focus", refocus);
    document.addEventListener("visibilitychange", refocus);
    return () => {
      window.removeEventListener("focus", refocus);
      document.removeEventListener("visibilitychange", refocus);
    };
  }, []);

  async function submit(value: string) {
    const said = value.trim();
    if (!said || busy) return;
    setBusy(true);
    try {
      const { result } = await api<{ result: SayResult }>("POST", "/api/say", {
        text: said,
        today: isoDate(new Date()),
        ...(asking && { asking }),
      });
      setText("");
      onResult(result);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  function toggleMic() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "es-ES";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setText(finalText + interim);
    };
    rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") onError("No se ha podido usar el micrófono del navegador.");
    };
    rec.onend = () => {
      setListening(false);
      if (finalText.trim()) submit(finalText);
    };
    recognition.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="flex items-center gap-2"
      >
        <input
          ref={input}
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            // Voice Flow (Handy) pastes with Ctrl+V: process the dictation right away.
            if ((e.nativeEvent as InputEvent).inputType === "insertFromPaste") submit(e.target.value);
          }}
          placeholder={asking ? "Di el tipo: «ropa», «ocio»…" : "Dicta o escribe un gasto…"}
          aria-label="Gasto u orden"
          className="input !py-3.5 text-base"
          disabled={busy}
        />
        {canListen && (
          <button
            type="button"
            onClick={toggleMic}
            className={`btn-round !h-[50px] !w-[50px] shrink-0 ${listening ? "!border-danger !bg-danger text-white" : ""}`}
            aria-label={listening ? "Parar" : "Hablar"}
            title="Micrófono del navegador"
          >
            <MicIcon />
          </button>
        )}
      </form>
      <p className="mt-2.5 px-1 text-xs text-muted">
        <kbd className="rounded-md border border-white/80 bg-soft px-1.5 py-0.5 font-semibold">Doble Shift</kbd> para dictar con Voice Flow, o escribe y pulsa Enter.
        Prueba «12,50 en el súper y 30 de gasolina», «borra el último» o «no, eran 15».
      </p>
    </div>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
