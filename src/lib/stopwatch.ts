/** Stopwatch logic, pure: it counts up with no breaks, to see how long something took. */

/** `since` is set while running; `elapsed` holds the time counted before the last pause. */
export type StopwatchState = {
  running: boolean;
  since: number | null;
  elapsed: number;
  taskId: number | null;
  focusMode: boolean;
  /** The total of the session just finished, shown until it is closed. */
  result: { ms: number; taskId: number | null } | null;
};

export const fresh = (taskId: number | null = null): StopwatchState => ({ running: false, since: null, elapsed: 0, taskId, focusMode: false, result: null });

export const isFresh = (st: StopwatchState) => !st.running && st.elapsed === 0;

export const elapsedOf = (st: StopwatchState, now: number) => st.elapsed + (st.running && st.since !== null ? Math.max(0, now - st.since) : 0);

export const start = (st: StopwatchState, now: number): StopwatchState => (st.running ? st : { ...st, running: true, since: now, result: null });

export const pause = (st: StopwatchState, now: number): StopwatchState => (st.running ? { ...st, running: false, since: null, elapsed: elapsedOf(st, now) } : st);

/** Stops and keeps the total to show it; the next session starts from zero on the same task. */
export const finish = (st: StopwatchState, now: number): StopwatchState => ({
  ...fresh(st.taskId),
  focusMode: st.focusMode,
  result: { ms: elapsedOf(st, now), taskId: st.taskId },
});
