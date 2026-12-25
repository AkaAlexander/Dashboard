"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { dict, type Lang } from "@/lib/i18n";
import { isoDate } from "@/lib/text";
import { announceVoice } from "./CarrotVoice";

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

type Props<R> = {
  lang: Lang;
  /** Where what you said is sent: "/api/say" (money) or "/api/tasks/say". */
  url: string;
  /** Expense whose category is being asked: saying just "ropa" answers it. */
  asking?: number | null;
  /** Placeholder, label and examples, when they are not the money ones. */
  texts?: { placeholder: string; aria: string; examples: string };
  onResult: (r: R) => void;
  onError: (message: string) => void;
};

/**
 * One text box that is always ready: Voice Flow pastes the dictation here (Ctrl+V) and it is processed
 * at once. You can also type and press Enter, or use the browser's microphone (on the phone).
 */
export function VoiceBox<R>({ lang, url, asking = null, texts, onResult, onError }: Props<R>) {
  const t = { ...dict(lang).voice, ...texts };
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
      const { result } = await api<{ result: R }>("POST", url, {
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
    rec.lang = t.speechLang;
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
      if (e.error !== "no-speech" && e.error !== "aborted") onError(t.micError);
    };
    rec.onend = () => {
      setListening(false);
      announceVoice(false);
      if (finalText.trim()) submit(finalText);
    };
    recognition.current = rec;
    setListening(true);
    announceVoice(true);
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
          placeholder={asking ? t.asking : t.placeholder}
          aria-label={t.aria}
          className="input !py-3.5 text-base"
          disabled={busy}
        />
        {canListen && (
          <button
            type="button"
            onClick={toggleMic}
            className={`btn-round !h-[50px] !w-[50px] shrink-0 ${listening ? "!border-danger !bg-danger text-[#fff]" : ""}`}
            aria-label={listening ? t.stop : t.speak}
            title={t.micTitle}
          >
            <MicIcon />
          </button>
        )}
      </form>
      <p className="mt-2.5 px-1 text-xs text-muted">
        <kbd className="rounded-md border border-white/80 bg-soft px-1.5 py-0.5 font-semibold">{t.shortcut}</kbd> {t.hint} {t.examples}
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
