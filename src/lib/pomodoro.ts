/** Pomodoro timer logic, pure: the component only ticks the clock and plays the sound. */

export type Phase = "focus" | "short" | "long";
export type PomodoroSettings = { focus: number; short: number; long: number; every: number; autoStart: boolean };

export const DEFAULT_SETTINGS: PomodoroSettings = { focus: 25, short: 5, long: 15, every: 4, autoStart: true };
/** Minutes (and periods, for `every`) you can choose. */
export const LIMITS = { focus: [1, 180], short: [1, 60], long: [1, 90], every: [2, 12] } as const;

const clamp = (n: unknown, [lo, hi]: readonly [number, number], fallback: number) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
};

/** Settings read from storage (or typed) back within limits. */
export function cleanSettings(raw: unknown): PomodoroSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    focus: clamp(r.focus, LIMITS.focus, DEFAULT_SETTINGS.focus),
    short: clamp(r.short, LIMITS.short, DEFAULT_SETTINGS.short),
    long: clamp(r.long, LIMITS.long, DEFAULT_SETTINGS.long),
    every: clamp(r.every, LIMITS.every, DEFAULT_SETTINGS.every),
    autoStart: typeof r.autoStart === "boolean" ? r.autoStart : DEFAULT_SETTINGS.autoStart,
  };
}

export const lengthOf = (phase: Phase, s: PomodoroSettings) => s[phase] * 60_000;

/**
 * `count`: focus periods finished since the last long break. `endsAt` is set while running, `left`
 * while paused. `ask`: the task to ask "have you finished it?" about, after a focus period on it.
 */
export type TimerState = {
  phase: Phase;
  running: boolean;
  endsAt: number | null;
  left: number;
  count: number;
  taskId: number | null;
  focusMode: boolean;
  ask: number | null;
};

export const idle = (s: PomodoroSettings, taskId: number | null = null): TimerState => ({
  phase: "focus",
  running: false,
  endsAt: null,
  left: lengthOf("focus", s),
  count: 0,
  taskId,
  focusMode: false,
  ask: null,
});

/** Not started yet, or stopped: the card shows "Start focus". */
export const isIdle = (st: TimerState, s: PomodoroSettings) =>
  !st.running && st.phase === "focus" && st.count === 0 && st.left === lengthOf("focus", s);

export const remaining = (st: TimerState, now: number) => (st.running && st.endsAt !== null ? Math.max(0, st.endsAt - now) : st.left);

function enter(st: TimerState, phase: Phase, s: PomodoroSettings, now: number, run: boolean): TimerState {
  const left = lengthOf(phase, s);
  return { ...st, phase, left, running: run, endsAt: run ? now + left : null };
}

/** A period has ended: focus → break (long every `every` focus periods) → focus. */
export function finish(st: TimerState, s: PomodoroSettings, now: number): TimerState {
  if (st.phase !== "focus") return enter({ ...st, ask: null }, "focus", s, now, s.autoStart);
  const done = st.count + 1;
  const long = done >= s.every;
  return enter({ ...st, count: long ? 0 : done, ask: st.taskId }, long ? "long" : "short", s, now, s.autoStart);
}

/** Skipping does not count a pomodoro: focus → short break, a break → focus. */
export function skip(st: TimerState, s: PomodoroSettings, now: number): TimerState {
  return enter({ ...st, ask: null }, st.phase === "focus" ? "short" : "focus", s, now, st.running || s.autoStart);
}

export function pause(st: TimerState, now: number): TimerState {
  return st.running ? { ...st, running: false, left: remaining(st, now), endsAt: null } : st;
}

export function resume(st: TimerState, now: number): TimerState {
  return st.running ? st : { ...st, running: true, endsAt: now + st.left };
}

/** "12:05"; an hour or more reads "1:02:05". A countdown rounds up, a stopwatch (`up`) down. */
export function clock(ms: number, up = false): string {
  const total = up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${String(m).padStart(2, "0")}:${sec}`;
}
