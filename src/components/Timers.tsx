"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Task } from "@/lib/db";
import { dict, type Lang } from "@/lib/i18n";
import {
  DEFAULT_SETTINGS,
  LIMITS,
  cleanSettings,
  clock,
  finish,
  idle,
  isIdle,
  lengthOf,
  pause,
  remaining,
  resume,
  skip,
  type PomodoroSettings,
  type TimerState,
} from "@/lib/pomodoro";
import * as sw from "@/lib/stopwatch";
import type { Timer } from "@/lib/task-parse";
import { Segmented } from "./Segmented";

const SETTINGS_KEY = "dashboard-pomodoro-settings";
const STATE_KEY = "dashboard-pomodoro-state";
const STOPWATCH_KEY = "dashboard-stopwatch-state";
const TAB_KEY = "dashboard-timer-tab";

// ---------- shared helpers ----------

/** A soft two-note chime made on the spot (no sound file). */
function chime(ctx: AudioContext | null, up: boolean) {
  if (!ctx) return;
  const notes = up ? [660, 990] : [880, 660];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.28;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.2);
  });
}

function notify(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  // Only when you are not looking at the page: otherwise the sound and the screen are enough.
  if (!document.hidden && document.hasFocus()) return;
  try {
    new Notification(title, { body, icon: "/logo.svg", silent: true });
  } catch {}
}

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/**
 * Full screen for the focus mode. Pressing Esc in full screen leaves full screen first:
 * `onLeft` then closes the focus mode too.
 */
function useFullscreen(onLeft: () => void) {
  const went = useRef(false);
  const left = useRef(onLeft);
  left.current = onLeft;
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && went.current) {
        went.current = false;
        left.current();
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const enter = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    if (document.fullscreenElement) return;
    document.documentElement
      .requestFullscreen?.()
      .then(() => {
        went.current = true;
      })
      .catch(() => {});
  }, []);
  // Only leaves a full screen the focus mode entered: if the whole Dashboard was already full screen, it stays.
  const exit = useCallback(() => {
    const mine = went.current;
    went.current = false;
    if (mine && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);
  return { enter, exit };
}

/** Which timer the card shows, remembered between visits. */
export function useTimerTab() {
  const [tab, setTab] = useState<Timer>("pomodoro");
  useEffect(() => {
    if (load<string>(TAB_KEY) === "stopwatch") setTab("stopwatch");
  }, []);
  return [
    tab,
    (next: Timer) => {
      localStorage.setItem(TAB_KEY, JSON.stringify(next));
      setTab(next);
    },
  ] as const;
}

// ---------- pomodoro ----------

/** The Pomodoro timer, kept in localStorage so a reload (or a visit to another page) does not lose it. */
export function usePomodoro({ lang, onFocusDone }: { lang: Lang; onFocusDone: (taskId: number) => void }) {
  const t = dict(lang).pomodoro;
  const [settings, setSettings] = useState<PomodoroSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<TimerState>(() => idle(DEFAULT_SETTINGS));
  const [now, setNow] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const focusDone = useRef(onFocusDone);
  focusDone.current = onFocusDone;
  const full = useFullscreen(() => setState((st) => ({ ...st, focusMode: false })));

  // Read what was saved once on the client (the server render uses the defaults).
  useEffect(() => {
    const s = cleanSettings(load(SETTINGS_KEY));
    const saved = load<TimerState>(STATE_KEY);
    setState(saved && typeof saved.left === "number" && ["focus", "short", "long"].includes(saved.phase) ? saved : idle(s));
    setSettings(s);
    setNow(Date.now());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }, [state, loaded]);

  useEffect(() => {
    if (!state.running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [state.running]);

  // A period has ended: sound, notification, count the pomodoro and move on.
  useEffect(() => {
    if (!state.running || state.endsAt === null || now < state.endsAt) return;
    const wasFocus = state.phase === "focus";
    chime(audio.current, !wasFocus);
    notify(t.title, wasFocus ? t.notify.focus : t.notify.break);
    if (wasFocus && state.taskId !== null) focusDone.current(state.taskId);
    setState(finish(state, settings, Date.now()));
  }, [now, state, settings, t]);

  const left = remaining(state, now);
  const resting = isIdle(state, settings);

  // The tab title shows the clock while a session is on.
  useEffect(() => {
    if (resting) return;
    const before = document.title;
    document.title = `${clock(left)} · ${t.phases[state.phase]}`;
    return () => {
      document.title = before;
    };
  }, [left, resting, state.phase, t]);

  /** Things only a click may do: sound, notifications and full screen. */
  function prepare() {
    full.enter();
    // Creating the audio takes a few tens of ms: do it just after the focus screen starts fading in,
    // so that frame is not delayed. The click still counts as permission for a few seconds.
    setTimeout(() => {
      try {
        audio.current ??= new AudioContext();
        audio.current.resume().catch(() => {});
      } catch {}
      if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
    }, 450);
  }

  const { exit } = full;
  /** Leaves the dark screen; the timer keeps going on the card. */
  const leave = useCallback(() => {
    exit();
    setState((st) => ({ ...st, focusMode: false }));
  }, [exit]);
  const toggle = useCallback(() => {
    try {
      audio.current?.resume().catch(() => {});
    } catch {}
    const at = Date.now();
    setNow(at);
    setState((st) => (st.running ? pause(st, at) : resume(st, at)));
  }, []);

  return {
    settings,
    state,
    left,
    resting,
    /** Starts a focus period (on a task, or the chosen one) and opens the focus mode. */
    start(taskId?: number | null) {
      prepare();
      const id = taskId === undefined ? state.taskId : taskId;
      setState((st) => {
        // Already focusing: only switch the task.
        if (st.phase === "focus" && !isIdle(st, settings)) return { ...st, taskId: id, focusMode: true, running: true, endsAt: st.running ? st.endsAt : Date.now() + st.left };
        return { ...resume({ ...idle(settings, id), count: st.count }, Date.now()), focusMode: true };
      });
    },
    enter() {
      prepare();
      setState((st) => ({ ...st, focusMode: true }));
    },
    leave,
    toggle,
    skip() {
      setState((st) => skip(st, settings, Date.now()));
    },
    stop() {
      exit();
      setState((st) => idle(settings, st.taskId));
    },
    setTask(id: number | null) {
      setState((st) => ({ ...st, taskId: id }));
    },
    /** Answer to "have you finished it?". */
    answered(done: boolean) {
      setState((st) => ({ ...st, ask: null, taskId: done && st.taskId === st.ask ? null : st.taskId }));
    },
    /** The task was finished or deleted elsewhere: forget it. */
    forget(ids: number[]) {
      setState((st) =>
        ids.includes(st.taskId ?? -1) || ids.includes(st.ask ?? -1)
          ? { ...st, taskId: ids.includes(st.taskId ?? -1) ? null : st.taskId, ask: ids.includes(st.ask ?? -1) ? null : st.ask }
          : st,
      );
    },
    saveSettings(next: PomodoroSettings) {
      const s = cleanSettings(next);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
      // A period that has not started yet takes the new length at once.
      setState((st) => (!st.running && st.left === lengthOf(st.phase, settings) ? { ...st, left: lengthOf(st.phase, s) } : st));
      setSettings(s);
    },
  };
}

export type Pomodoro = ReturnType<typeof usePomodoro>;

// ---------- stopwatch ----------

/** A stopwatch with no breaks. Finishing gives the total; `onFinish` adds it to the task. */
export function useStopwatch({ lang, onFinish }: { lang: Lang; onFinish: (taskId: number, seconds: number) => void }) {
  const t = dict(lang).stopwatch;
  const [state, setState] = useState<sw.StopwatchState>(() => sw.fresh());
  const [now, setNow] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const finished = useRef(onFinish);
  finished.current = onFinish;
  const full = useFullscreen(() => setState((st) => ({ ...st, focusMode: false })));

  useEffect(() => {
    const saved = load<sw.StopwatchState>(STOPWATCH_KEY);
    if (saved && typeof saved.elapsed === "number") setState(saved);
    setNow(Date.now());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STOPWATCH_KEY, JSON.stringify(state));
  }, [state, loaded]);

  useEffect(() => {
    if (!state.running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [state.running]);

  const elapsed = sw.elapsedOf(state, now);
  const resting = sw.isFresh(state);

  useEffect(() => {
    if (resting) return;
    const before = document.title;
    document.title = `${clock(elapsed, true)} · ${t.title}`;
    return () => {
      document.title = before;
    };
  }, [elapsed, resting, t]);

  const { exit } = full;
  const leave = useCallback(() => {
    exit();
    setState((st) => ({ ...st, focusMode: false }));
  }, [exit]);
  const toggle = useCallback(() => {
    const at = Date.now();
    setNow(at);
    setState((st) => (st.running ? sw.pause(st, at) : sw.start(st, at)));
  }, []);

  return {
    state,
    elapsed,
    resting,
    start(taskId?: number | null) {
      full.enter();
      const at = Date.now();
      setNow(at);
      setState((st) => ({ ...sw.start({ ...st, taskId: taskId === undefined ? st.taskId : taskId }, at), focusMode: true }));
    },
    enter() {
      full.enter();
      setState((st) => ({ ...st, focusMode: true }));
    },
    leave,
    toggle,
    /** Stops and shows the total. */
    finish() {
      const at = Date.now();
      const ms = sw.elapsedOf(state, at);
      const seconds = Math.floor(ms / 1000);
      if (state.taskId !== null && seconds >= 1) finished.current(state.taskId, seconds);
      setNow(at);
      setState((st) => sw.finish(st, at));
    },
    /** Closes the total (and the focus mode). */
    close() {
      exit();
      setState((st) => ({ ...st, result: null, focusMode: false }));
    },
    /** Throws the time away without saving it. */
    stop() {
      exit();
      setState((st) => sw.fresh(st.taskId));
    },
    setTask(id: number | null) {
      setState((st) => ({ ...st, taskId: id }));
    },
    forget(ids: number[]) {
      setState((st) => (ids.includes(st.taskId ?? -1) ? { ...st, taskId: null } : st));
    },
  };
}

export type Stopwatch = ReturnType<typeof useStopwatch>;

/** "1 h 05 min", "12 min", "40 s": time spent on a task. */
export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

// ---------- the card ----------

type CardProps = {
  lang: Lang;
  tab: Timer;
  onTab: (tab: Timer) => void;
  pomodoro: Pomodoro;
  stopwatch: Stopwatch;
  tasks: Task[];
  onDone: (task: Task) => void;
};

/** Pomodoro and stopwatch, side by side as two tabs. */
export function TimerCard({ lang, tab, onTab, pomodoro, stopwatch, tasks, onDone }: CardProps) {
  const t = dict(lang);
  const [editing, setEditing] = useState(false);
  const pending = tasks.filter((x) => !x.done);
  const busy = (x: Timer) => (x === "pomodoro" ? !pomodoro.resting : !stopwatch.resting);

  return (
    <section className="card">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Segmented
          tabs
          label={t.stopwatch.tabs}
          value={tab}
          className="w-[124px] bg-white/60"
          itemClass="h-10"
          onChange={(x) => {
            onTab(x);
            setEditing(false);
          }}
          options={(["pomodoro", "stopwatch"] as const).map((x) => ({
            value: x,
            aria: x === "pomodoro" ? t.pomodoro.title : t.stopwatch.title,
            title: x === "pomodoro" ? t.pomodoro.title : t.stopwatch.title,
            on: "bg-white ring-2 ring-accent",
            label: (
              <span className={`relative grid h-full place-items-center transition-[opacity,filter] duration-300 ${tab === x ? "" : "opacity-70 grayscale-[35%] hover:opacity-100 hover:grayscale-0"}`}>
                {x === "pomodoro" ? <CarrotIcon className="h-8 w-8" /> : <StopwatchIcon className="h-6 w-6 text-ink/75" />}
                {/* A dot on the other tab when it is still counting. */}
                {tab !== x && busy(x) && <span className="anim-pop absolute right-1.5 top-1 h-2 w-2 rounded-full bg-accent-strong ring-2 ring-white" />}
              </span>
            ),
          }))}
        />
        {tab === "pomodoro" && (
          <button onClick={() => setEditing((v) => !v)} className={`btn-round anim-in !h-9 !w-9 ${editing ? "!bg-accent" : ""}`} aria-label={t.pomodoro.settings} aria-expanded={editing} title={t.pomodoro.settings}>
            <span className={`grid place-items-center transition-transform duration-500 ${editing ? "rotate-90" : ""}`}>
              <GearIcon />
            </span>
          </button>
        )}
      </div>

      {/* The panel rises in when you switch tab or open the settings. */}
      <div key={`${tab}-${editing}`} className="anim-in">
      {tab === "pomodoro" ? (
        editing ? (
          <SettingsForm
            lang={lang}
            settings={pomodoro.settings}
            onSave={(s) => {
              pomodoro.saveSettings(s);
              setEditing(false);
            }}
          />
        ) : (
          <PomodoroPanel lang={lang} p={pomodoro} pending={pending} />
        )
      ) : (
        <StopwatchPanel lang={lang} s={stopwatch} pending={pending} tasks={tasks} onDone={onDone} />
      )}
      </div>
    </section>
  );
}

function TaskSelect({ lang, id, value, pending, onChange }: { lang: Lang; id: string; value: number | null; pending: Task[]; onChange: (id: number | null) => void }) {
  const t = dict(lang).pomodoro;
  return (
    <>
      <label className="label" htmlFor={id}>
        {t.task}
      </label>
      <select id={id} className="input mb-4" value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{t.noTask}</option>
        {pending.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
          </option>
        ))}
      </select>
    </>
  );
}

function PomodoroPanel({ lang, p, pending }: { lang: Lang; p: Pomodoro; pending: Task[] }) {
  const t = dict(lang).pomodoro;
  const { state, settings } = p;
  const progress = 1 - p.left / lengthOf(state.phase, settings);
  const isBreak = state.phase !== "focus";
  return (
    <>
      <Segmented
        label={t.title}
        value={state.phase}
        itemClass="py-1.5 text-xs font-semibold"
        options={[
          { value: "focus", label: t.phases.focus },
          { value: "short", label: t.phases.short, on: "bg-gain-soft", text: "text-gain" },
          { value: "long", label: t.phases.long, on: "bg-gain-soft", text: "text-gain" },
        ]}
      />

      <div className="my-6 text-center">
        <p className={`tabular text-7xl font-extrabold tracking-tight transition-colors duration-500 ${isBreak ? "text-gain" : ""}`}>{clock(p.left)}</p>
        <div className="mx-auto mt-4 h-1.5 max-w-[240px] overflow-hidden rounded-full bg-line">
          <div className={`h-full origin-left rounded-full transition-[transform,background-color] duration-300 ${isBreak ? "bg-gain" : "bg-accent-strong"}`} style={{ transform: `scaleX(${progress})` }} />
        </div>
        <p className="mt-3 text-xs font-medium text-muted">
          {!state.running && !p.resting ? `${t.paused} · ` : ""}
          {t.cycle(Math.min(settings.every, state.count + (state.phase === "focus" ? 1 : 0)) || settings.every, settings.every)}
        </p>
      </div>

      <TaskSelect lang={lang} id="pomodoro-task" value={state.taskId} pending={pending} onChange={p.setTask} />

      {p.resting ? (
        <IconButton big label={t.start} onClick={() => p.start()} icon={<PlayIcon className="h-6 w-6" />} />
      ) : (
        <div className="grid grid-cols-4 gap-2">
          <IconButton big label={t.back} onClick={() => p.enter()} icon={<FocusIcon />} />
          <IconButton label={state.running ? t.pause : t.resume} onClick={p.toggle} icon={state.running ? <PauseIcon /> : <PlayIcon className="h-6 w-6" />} swap={state.running} />
          <IconButton label={t.skip} onClick={p.skip} icon={<SkipIcon />} />
          <IconButton label={t.stop} onClick={p.stop} icon={<StopIcon />} />
        </div>
      )}
    </>
  );
}

function StopwatchPanel({ lang, s, pending, tasks, onDone }: { lang: Lang; s: Stopwatch; pending: Task[]; tasks: Task[]; onDone: (task: Task) => void }) {
  const t = dict(lang);
  const { state } = s;
  return (
    <>
      <div className="my-6 text-center">
        <p className="tabular text-7xl font-extrabold tracking-tight">{clock(s.elapsed, true)}</p>
        <p className="mt-3 text-xs font-medium text-muted">{!state.running && !s.resting ? t.pomodoro.paused : t.stopwatch.hint}</p>
      </div>

      {state.result && !state.focusMode && <Result lang={lang} s={s} tasks={tasks} onDone={onDone} />}

      <TaskSelect lang={lang} id="stopwatch-task" value={state.taskId} pending={pending} onChange={s.setTask} />

      {s.resting ? (
        <IconButton big label={t.stopwatch.start} onClick={() => s.start()} icon={<PlayIcon className="h-6 w-6" />} />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <IconButton big label={t.pomodoro.back} onClick={() => s.enter()} icon={<FocusIcon />} />
          <IconButton label={state.running ? t.pomodoro.pause : t.pomodoro.resume} onClick={s.toggle} icon={state.running ? <PauseIcon /> : <PlayIcon className="h-6 w-6" />} swap={state.running} />
          <IconButton label={t.stopwatch.finish} onClick={s.finish} icon={<FlagIcon />} />
        </div>
      )}
    </>
  );
}

/** "You took 42:10 on …", with "Mark as done" when it was on a task. */
function Result({ lang, s, tasks, onDone, dark }: { lang: Lang; s: Stopwatch; tasks: Task[]; onDone: (task: Task) => void; dark?: boolean }) {
  const t = dict(lang).stopwatch;
  const result = s.state.result;
  if (!result) return null;
  const task = tasks.find((x) => x.id === result.taskId) ?? null;
  const time = clock(result.ms, true);
  const primary = dark ? "rounded-full bg-[#f4a470] px-5 py-2.5 text-sm font-bold text-[#4a2914] transition hover:bg-[#f8b98d]" : "btn btn-primary";
  const ghost = dark ? "rounded-full border border-[rgba(255,255,255,0.15)] px-5 py-2.5 text-sm font-semibold text-[#f2eeeb]/80 transition hover:bg-[rgba(255,255,255,0.1)]" : "btn btn-ghost";
  return (
    <div className={`anim-in ${dark ? "flex flex-col items-center gap-4 text-center" : "mb-4 rounded-2xl bg-accent-soft/80 p-4"}`}>
      <p className={dark ? "text-lg font-semibold" : "font-semibold"}>{task ? t.result(time, task.title) : t.resultNoTask(time)}</p>
      <div className={`flex flex-wrap gap-2 ${dark ? "justify-center" : "mt-3"}`}>
        {task && !task.done && (
          <button
            className={primary}
            onClick={() => {
              onDone(task);
              s.close();
            }}
          >
            {t.markDone}
          </button>
        )}
        <button className={ghost} onClick={s.close}>
          {t.close}
        </button>
      </div>
    </div>
  );
}

function SettingsForm({ lang, settings, onSave }: { lang: Lang; settings: PomodoroSettings; onSave: (s: PomodoroSettings) => void }) {
  const t = dict(lang).pomodoro;
  const [draft, setDraft] = useState<Record<string, string | boolean>>({
    focus: String(settings.focus),
    short: String(settings.short),
    long: String(settings.long),
    every: String(settings.every),
    autoStart: settings.autoStart,
  });
  const field = (key: "focus" | "short" | "long" | "every", label: string, unit: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="number"
          className="input tabular"
          min={LIMITS[key][0]}
          max={LIMITS[key][1]}
          value={draft[key] as string}
          onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
        />
        <span className="shrink-0 text-sm text-muted">{unit}</span>
      </span>
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(cleanSettings(draft));
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        {field("focus", t.focusMin, t.minutes)}
        {field("short", t.shortMin, t.minutes)}
        {field("long", t.longMin, t.minutes)}
        {field("every", t.every, t.everyUnit)}
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" className="h-4 w-4 accent-[#f4a470]" checked={draft.autoStart as boolean} onChange={(e) => setDraft((d) => ({ ...d, autoStart: e.target.checked }))} />
        {t.autoStart}
      </label>
      <div className="flex justify-between gap-2 pt-1">
        <button type="button" className="btn btn-ghost" onClick={() => onSave(DEFAULT_SETTINGS)}>
          {t.reset}
        </button>
        <button className="btn btn-primary">{t.done}</button>
      </div>
    </form>
  );
}

// ---------- focus mode ----------

type ScreenProps = {
  lang: Lang;
  label: string;
  color: string;
  time: string;
  /** 0 to 1 around the ring. */
  progress: number;
  /** Animate the ring (a countdown); the stopwatch ring restarts every minute, so it jumps. */
  smooth: boolean;
  running: boolean;
  subtitle: string | null;
  dots?: { done: number; total: number };
  controls: { label: string; icon: React.ReactNode; on: () => void }[];
  keys: string;
  onToggle: () => void;
  onLeave: () => void;
  /** A question or result that replaces the controls while it is shown. */
  prompt?: React.ReactNode;
  /** Fading out after leaving the focus mode. */
  leaving?: boolean;
};

/** Full screen and dark: only the clock. The controls show up when you move the mouse. */
function FocusScreen({ lang, label, color, time, progress, smooth, running, subtitle, dots, controls, keys, onToggle, onLeave, prompt, leaving }: ScreenProps) {
  const t = dict(lang).pomodoro;
  const box = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), 2500);
  }, []);

  useEffect(() => {
    box.current?.focus();
    wake();
    // No scrolling behind. (The screen is opaque, so the page under it keeps its colours: changing
    // them would restyle the whole page and drop a frame.)
    const before = { overflow: document.body.style.overflow };
    document.body.style.overflow = "hidden";
    const meta = document.querySelector('meta[name="theme-color"]');
    const color = meta?.getAttribute("content");
    meta?.setAttribute("content", "#121011");
    return () => {
      clearTimeout(timer.current);
      document.body.style.overflow = before.overflow;
      if (color) meta?.setAttribute("content", color);
    };
  }, [wake]);

  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onLeave();
      } else if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        onToggle();
        wake();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onLeave, onToggle, wake, leaving]);

  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseMove={wake}
      onClick={wake}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#121011] text-[#f2eeeb] outline-none ${leaving ? "anim-fade-out pointer-events-none" : "anim-fade-in"} ${awake || prompt ? "" : "cursor-none"}`}
    >
      <div className="anim-zoom-in relative grid place-items-center" style={{ width: "min(78vh, 88vw)", height: "min(78vh, 88vw)" }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1.2" />
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            className={smooth ? "transition-[stroke-dashoffset,stroke] duration-300" : "transition-[stroke] duration-500"}
          />
        </svg>
        <div className="relative text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em]" style={{ color }}>
            {label}
            {!running && ` · ${t.paused}`}
          </p>
          <p className="tabular font-extrabold leading-none tracking-tight" style={{ fontSize: "min(17vh, 19vw)" }}>
            {time}
          </p>
          {subtitle && !prompt && <p className="mx-auto mt-4 max-w-[60vw] truncate text-lg font-medium text-[#f2eeeb]/55">{subtitle}</p>}
          {prompt && <div className="anim-in mt-6">{prompt}</div>}
          {dots && !prompt && (
            <div className="mt-5 flex justify-center gap-2" aria-label={t.cycle(dots.done, dots.total)}>
              {Array.from({ length: dots.total }, (_, i) => (
                <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < dots.done ? "bg-[#f4a470]" : "bg-[rgba(255,255,255,0.15)]"}`} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={`absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 pb-8 transition-opacity duration-500 ${awake && !prompt ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="flex gap-3">
          {controls.map((b, i) => (
            <button
              key={i}
              onClick={b.on}
              aria-label={b.label}
              title={b.label}
              className="grid h-14 w-20 place-items-center rounded-full border-2 border-[rgba(244,164,112,0.4)] bg-[rgba(244,164,112,0.08)] text-[#f4a470] transition hover:bg-[rgba(244,164,112,0.18)] hover:text-[#f8b98d] active:scale-90"
            >
              <span key={b.label} className="anim-pop grid place-items-center [&_svg]:h-7 [&_svg]:w-7">
                {b.icon}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs text-[#f2eeeb]/35">{keys}</p>
      </div>
    </div>
  );
}

export function PomodoroFocus({ lang, pomodoro: p, task, askTask, leaving, onFinished }: { lang: Lang; pomodoro: Pomodoro; task: Task | null; askTask: Task | null; leaving?: boolean; onFinished: (task: Task) => void }) {
  const t = dict(lang).pomodoro;
  const { state, settings } = p;
  const isBreak = state.phase !== "focus";
  const asking = askTask && isBreak;
  return (
    <FocusScreen
      lang={lang}
      leaving={leaving}
      label={t.phases[state.phase]}
      color={isBreak ? "#5fbf8f" : "#f4a470"}
      time={clock(p.left)}
      progress={1 - p.left / lengthOf(state.phase, settings)}
      smooth
      running={state.running}
      subtitle={task?.title ?? null}
      dots={{ done: state.count, total: settings.every }}
      keys={t.keys}
      onToggle={p.toggle}
      onLeave={p.leave}
      controls={[
        { label: state.running ? t.pause : t.resume, icon: state.running ? <PauseIcon /> : <PlayIcon className="h-6 w-6" />, on: p.toggle },
        { label: t.skip, icon: <SkipIcon />, on: p.skip },
        { label: t.stop, icon: <StopIcon />, on: p.stop },
        { label: t.exit, icon: <ExitIcon />, on: p.leave },
      ]}
      prompt={
        asking ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="text-lg font-semibold">{t.finishedQ(askTask.title)}</p>
            <div className="flex gap-2">
              <button
                className="rounded-full bg-[#f4a470] px-5 py-2.5 text-sm font-bold text-[#4a2914] transition hover:bg-[#f8b98d]"
                onClick={() => {
                  onFinished(askTask);
                  p.answered(true);
                }}
              >
                {t.yes}
              </button>
              <button className="rounded-full border border-[rgba(255,255,255,0.15)] px-5 py-2.5 text-sm font-semibold text-[#f2eeeb]/80 transition hover:bg-[rgba(255,255,255,0.1)]" onClick={() => p.answered(false)}>
                {t.notYet}
              </button>
            </div>
          </div>
        ) : undefined
      }
    />
  );
}

export function StopwatchFocus({ lang, stopwatch: s, tasks, leaving, onDone }: { lang: Lang; stopwatch: Stopwatch; tasks: Task[]; leaving?: boolean; onDone: (task: Task) => void }) {
  const t = dict(lang);
  const { state } = s;
  const task = tasks.find((x) => x.id === state.taskId) ?? null;
  const result = state.result;
  return (
    <FocusScreen
      lang={lang}
      leaving={leaving}
      label={t.stopwatch.label}
      color="#f4a470"
      time={clock(result ? result.ms : s.elapsed, true)}
      // The ring goes round once a minute.
      progress={result ? 1 : (s.elapsed % 60_000) / 60_000}
      smooth={false}
      running={state.running || Boolean(result)}
      subtitle={task?.title ?? null}
      keys={t.stopwatch.keys}
      onToggle={result ? () => {} : s.toggle}
      onLeave={result ? s.close : s.leave}
      controls={[
        { label: state.running ? t.pomodoro.pause : t.pomodoro.resume, icon: state.running ? <PauseIcon /> : <PlayIcon className="h-6 w-6" />, on: s.toggle },
        { label: t.stopwatch.finish, icon: <FlagIcon />, on: s.finish },
        { label: t.pomodoro.exit, icon: <ExitIcon />, on: s.leave },
      ]}
      prompt={result ? <Result lang={lang} s={s} tasks={tasks} onDone={onDone} dark /> : undefined}
    />
  );
}

// ---------- icons ----------

/**
 * An orange pill with only an icon, as wide as its place (the row fills the width of the task box above). The word
 * stays as its tooltip and for screen readers. `big` is the main action (filled), the rest are outlined. `swap`
 * re-mounts the icon when it changes (pause ↔ play), so it pops in.
 */
function IconButton({ label, icon, onClick, big, swap }: { label: string; icon: React.ReactNode; onClick: () => void; big?: boolean; swap?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid h-[52px] w-full place-items-center rounded-full transition active:scale-[0.94] ${
        big
          ? "bg-accent text-accent-ink shadow-[0_12px_30px_-12px_rgba(230,120,60,0.7)] hover:bg-accent-strong hover:text-[#fff]"
          : "border-2 border-accent-strong/55 bg-accent-soft/40 text-[#e2733a] hover:border-accent-strong hover:bg-accent-soft"
      }`}
    >
      <span key={swap === undefined ? undefined : String(swap)} className="anim-pop grid place-items-center">
        {icon}
      </span>
    </button>
  );
}

// Chunky, soft icons: filled shapes with a thick round stroke of the same colour, so every corner is rounded.
const soft = { fill: "currentColor", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const line = { fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <rect x="5.5" y="4.5" width="4.6" height="15" rx="2.3" fill="currentColor" />
      <rect x="13.9" y="4.5" width="4.6" height="15" rx="2.3" fill="currentColor" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="currentColor" />
    </svg>
  );
}

function SkipIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <path d="M5.5 6.6v10.8a1.2 1.2 0 0 0 1.9 1L14.6 13a1.2 1.2 0 0 0 0-2L7.4 5.6a1.2 1.2 0 0 0-1.9 1z" {...soft} />
      <rect x="16.4" y="5" width="3.6" height="14" rx="1.8" fill="currentColor" />
    </svg>
  );
}

/** Finish the stopwatch: a finish flag. */
function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <path d="M6 20.5V4.5" {...line} />
      <path d="M6.5 4.8h10.2a.9.9 0 0 1 .75 1.4L15.6 9l1.85 2.8a.9.9 0 0 1-.75 1.4H6.5z" {...soft} />
    </svg>
  );
}

/** Leave the focus screen: a door with an arrow out. */
function ExitIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...line} aria-hidden>
      <path d="M13 4.5H7.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H13" />
      <path d="M11 12h9M16.8 8.6 20.2 12l-3.4 3.4" />
    </svg>
  );
}

/** Back to the focus screen: soft corners opening out, around a dot. */
function FocusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" {...line} aria-hidden>
      <path d="M4.5 9V7a2.5 2.5 0 0 1 2.5-2.5h2M15 4.5h2A2.5 2.5 0 0 1 19.5 7v2M4.5 15v2A2.5 2.5 0 0 0 7 19.5h2M15 19.5h2a2.5 2.5 0 0 0 2.5-2.5v-2" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** The Pomodoro tab: a little smiling carrot. */
export function CarrotIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <g fill="#6cc070" stroke="#3f9a4a" strokeWidth="0.8">
        <ellipse cx="12.6" cy="5.4" rx="2" ry="3.6" transform="rotate(-28 12.6 5.4)" />
        <ellipse cx="19.4" cy="5.4" rx="2" ry="3.6" transform="rotate(28 19.4 5.4)" />
        <ellipse cx="16" cy="4.2" rx="2.1" ry="3.9" />
      </g>
      <path
        d="M8.6 12.2C8.6 9.3 11 7.6 16 7.6s7.4 1.7 7.4 4.6c0 6-4.1 13.4-6.6 16.6a1 1 0 0 1-1.6 0C12.7 25.6 8.6 18.2 8.6 12.2Z"
        fill="#f79a4d"
        stroke="#d9702a"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M12.6 20.6h2M17.6 23.4h1.8M18.4 18.6h1.6" stroke="#d9702a" strokeWidth="1" strokeLinecap="round" />
      <ellipse cx="11.7" cy="14.9" rx="1.35" ry="0.85" fill="#ff8a8a" opacity="0.65" />
      <ellipse cx="20.3" cy="14.9" rx="1.35" ry="0.85" fill="#ff8a8a" opacity="0.65" />
      <circle cx="13.4" cy="12.6" r="1.15" fill="#3a2414" />
      <circle cx="18.6" cy="12.6" r="1.15" fill="#3a2414" />
      <circle cx="13.8" cy="12.2" r="0.38" fill="#fff" />
      <circle cx="19" cy="12.2" r="0.38" fill="#fff" />
      <path d="M14.7 15.2q1.3 1.2 2.6 0" fill="none" stroke="#3a2414" strokeWidth="0.95" strokeLinecap="round" />
    </svg>
  );
}

function StopwatchIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 13.5V9.5M10 2.5h4M12 2.5V6M18.5 6.5l1.4-1.4" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export function PlayIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M8 6.2v11.6a1.6 1.6 0 0 0 2.4 1.4l9.2-5.8a1.6 1.6 0 0 0 0-2.8l-9.2-5.8A1.6 1.6 0 0 0 8 6.2z" fill="currentColor" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}
