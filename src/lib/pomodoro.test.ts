import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, cleanSettings, clock, finish, idle, isIdle, pause, remaining, resume, skip } from "./pomodoro";

const s = DEFAULT_SETTINGS;
const MIN = 60_000;

describe("pomodoro", () => {
  it("goes focus → short break, and a long break every 4", () => {
    let st = resume({ ...idle(s, 7) }, 0);
    const phases: string[] = [];
    for (let i = 0; i < 8; i++) {
      st = finish(st, s, 0);
      phases.push(st.phase);
    }
    expect(phases).toEqual(["short", "focus", "short", "focus", "short", "focus", "long", "focus"]);
  });

  it("asks about the task after focus, and stops asking when the next focus starts", () => {
    const st = finish(resume(idle(s, 7), 0), s, 1000);
    expect(st).toMatchObject({ phase: "short", ask: 7, count: 1, running: true, endsAt: 1000 + 5 * MIN });
    expect(finish(st, s, 0).ask).toBeNull();
  });

  it("without auto start the next period waits", () => {
    const st = finish(resume(idle({ ...s, autoStart: false }), 0), { ...s, autoStart: false }, 0);
    expect(st).toMatchObject({ phase: "short", running: false, endsAt: null, left: 5 * MIN });
  });

  it("pauses and resumes keeping the time left", () => {
    const run = resume(idle(s), 0);
    const paused = pause(run, 10 * MIN);
    expect(remaining(paused, 99 * MIN)).toBe(15 * MIN);
    expect(remaining(resume(paused, 20 * MIN), 21 * MIN)).toBe(14 * MIN);
  });

  it("skipping does not count a pomodoro", () => {
    const st = skip(resume(idle(s, 3), 0), s, 0);
    expect(st).toMatchObject({ phase: "short", count: 0, ask: null });
  });

  it("knows when it is idle", () => {
    expect(isIdle(idle(s), s)).toBe(true);
    expect(isIdle(resume(idle(s), 0), s)).toBe(false);
  });

  it("keeps settings within limits", () => {
    expect(cleanSettings({ focus: 0, short: "10", long: 500, every: 1.6, autoStart: "x" })).toEqual({ focus: 1, short: 10, long: 90, every: 2, autoStart: true });
    expect(cleanSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("formats the clock", () => {
    expect(clock(25 * MIN)).toBe("25:00");
    expect(clock(61_001)).toBe("01:02");
    expect(clock(0)).toBe("00:00");
    expect(clock(62 * MIN + 5000)).toBe("1:02:05");
  });
});
