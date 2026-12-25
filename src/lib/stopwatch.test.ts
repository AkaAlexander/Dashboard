import { describe, expect, it } from "vitest";
import { elapsedOf, finish, fresh, isFresh, pause, start } from "./stopwatch";

describe("stopwatch", () => {
  it("counts up across pauses", () => {
    let st = start(fresh(4), 1_000);
    expect(elapsedOf(st, 61_000)).toBe(60_000);
    st = pause(st, 61_000);
    expect(elapsedOf(st, 999_000)).toBe(60_000);
    st = start(st, 100_000);
    expect(elapsedOf(st, 130_000)).toBe(90_000);
  });

  it("finishing keeps the total and the task, and starts again from zero", () => {
    const st = finish(start(fresh(4), 0), 125_000);
    expect(st.result).toEqual({ ms: 125_000, taskId: 4 });
    expect(isFresh(st)).toBe(true);
    expect(st.taskId).toBe(4);
    expect(start(st, 0).result).toBeNull();
  });
});
