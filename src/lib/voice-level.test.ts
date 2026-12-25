import { describe, expect, it } from "vitest";
import { doubleShift, handyState, voiceLevel } from "./voice-level";

const tray = (icon: string) => `[2026-12-25][handy_app_lib::tray][DEBUG] tray apply: icon=resources/${icon}.png menu=rebuilt`;

describe("handyState", () => {
  it("reads the tray icon Handy logs", () => {
    expect(handyState(tray("tray_recording"))).toBe("recording");
    expect(handyState(tray("tray_transcribing"))).toBe("working");
    expect(handyState(tray("tray_idle"))).toBe("idle");
  });
  it("ignores other modules and lines", () => {
    expect(handyState("[x][other][INFO] tray_idle")).toBeNull();
    expect(handyState("[x][handy_app_lib::managers::history][DEBUG] Saved history entry with id 14")).toBeNull();
  });
});

describe("voiceLevel", () => {
  it("stays at 0 in silence", () => {
    const m = { loudest: 0, level: 0 };
    for (let i = 0; i < 30; i++) expect(voiceLevel(0.003, m)).toBe(0);
  });
  it("rises fast with the voice and falls slowly", () => {
    const m = { loudest: 0, level: 0 };
    const up = voiceLevel(0.3, m);
    expect(up).toBeGreaterThan(0.4);
    voiceLevel(0.3, m);
    const before = m.level;
    const down = voiceLevel(0, m);
    expect(down).toBeLessThan(before);
    expect(down).toBeGreaterThan(before * 0.8);
  });
  it("a quiet microphone still moves it", () => {
    const m = { loudest: 0, level: 0 };
    let v = 0;
    for (let i = 0; i < 20; i++) v = voiceLevel(0.03, m);
    expect(v).toBeGreaterThan(0.5);
  });
  it("is always between 0 and 1", () => {
    const m = { loudest: 0, level: 0 };
    for (const p of [5, -1, 0.5, 1, 0]) {
      const v = voiceLevel(p, m);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe("doubleShift", () => {
  it("fires on two quick Shift presses", () => {
    const m = { last: 0 };
    expect(doubleShift("Shift", false, 1000, m)).toBe(false);
    expect(doubleShift("Shift", false, 1200, m)).toBe(true);
  });
  it("not when they are too far apart", () => {
    const m = { last: 0 };
    doubleShift("Shift", false, 1000, m);
    expect(doubleShift("Shift", false, 1600, m)).toBe(false);
  });
  it("not when another key comes in between (typing a capital letter)", () => {
    const m = { last: 0 };
    doubleShift("Shift", false, 1000, m);
    doubleShift("A", false, 1050, m);
    expect(doubleShift("Shift", false, 1100, m)).toBe(false);
  });
  it("holding Shift down does not count", () => {
    const m = { last: 0 };
    doubleShift("Shift", false, 1000, m);
    expect(doubleShift("Shift", true, 1100, m)).toBe(false);
  });
  it("a third press starts over", () => {
    const m = { last: 0 };
    doubleShift("Shift", false, 1000, m);
    doubleShift("Shift", false, 1100, m);
    expect(doubleShift("Shift", false, 1200, m)).toBe(false);
  });
});
