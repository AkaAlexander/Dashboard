"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import type { Task } from "@/lib/db";
import { dict, type Lang } from "@/lib/i18n";
import { useLeaving, usePresence } from "@/lib/motion";
import type { Priority, Timer } from "@/lib/task-parse";
import type { TaskSayResult } from "@/lib/task-say";
import { PlayIcon, PomodoroFocus, StopwatchFocus, TimerCard, duration, usePomodoro, useStopwatch, useTimerTab } from "./Timers";
import { Segmented } from "./Segmented";
import { Toast, useToast } from "./Toast";
import { VoiceBox } from "./VoiceBox";

type Props = { lang: Lang; tasks: Task[] };

const NEXT: Record<Priority, Priority> = { normal: "high", high: "low", low: "normal" };
const PILL: Record<Priority, string> = {
  high: "bg-danger/10 text-danger",
  normal: "bg-white/70 text-muted",
  low: "bg-line text-muted",
};

/** Everything a task restore needs, to undo a delete. */
const restorable = (x: Task) => ({ title: x.title, priority: x.priority, said: x.said, doneAt: x.doneAt, pomodoros: x.pomodoros, seconds: x.seconds, createdAt: x.createdAt });

export function Tasks({ lang, tasks }: Props) {
  const router = useRouter();
  const t = dict(lang).tasks;
  const { toast, show, close } = useToast();
  const refresh = () => router.refresh();
  const error = (message: string) => show({ message, tone: "error" });
  const pomodoro = usePomodoro({
    lang,
    onFocusDone: (id) => {
      api("PATCH", `/api/tasks/${id}`, { addPomodoro: true }).then(refresh, () => {});
    },
  });
  const stopwatch = useStopwatch({
    lang,
    onFinish: (id, seconds) => {
      api("PATCH", `/api/tasks/${id}`, { addSeconds: seconds }).then(refresh, (e: Error) => error(e.message));
    },
  });
  const [tab, setTab] = useTimerTab();

  /** ▶ on a task, or "modo foco" by voice: the timer named, or the one on screen. Only one runs at a time. */
  function startTimer(taskId: number | undefined, timer: Timer = tab) {
    setTab(timer);
    if (timer === "stopwatch") {
      if (!pomodoro.resting) pomodoro.stop();
      stopwatch.start(taskId);
    } else {
      if (!stopwatch.resting) stopwatch.finish();
      pomodoro.start(taskId);
    }
  }
  const forget = (ids: number[]) => {
    pomodoro.forget(ids);
    stopwatch.forget(ids);
  };

  const pending = tasks.filter((x) => !x.done);
  const done = tasks.filter((x) => x.done);
  const urgent = pending.filter((x) => x.priority === "high").length;
  const pct = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
  const byId = new Map(tasks.map((x) => [x.id, x]));

  const restore = (list: Task[]) => api("POST", "/api/tasks", { items: list.map(restorable) });
  const putBack = (list: Task[]) => Promise.all(list.map((x) => api("PATCH", `/api/tasks/${x.id}`, { doneAt: x.doneAt, priority: x.priority })));

  function deleted(list: Task[]) {
    forget(list.map((x) => x.id));
    show({ tone: "ok", message: list.length === 1 ? t.toast.deleted(list[0].title) : t.toast.deletedMany(list.length), undo: () => restore(list) });
  }

  function onResult(r: TaskSayResult) {
    switch (r.kind) {
      case "none":
        return error(r.reason);
      case "added":
        show({
          tone: "ok",
          message: r.tasks.length === 1 ? t.toast.added(r.tasks[0].title) : t.toast.addedMany(r.tasks.length),
          undo: () => api("DELETE", "/api/tasks", { ids: r.tasks.map((x) => x.id) }),
        });
        break;
      case "deleted":
        deleted(r.tasks);
        break;
      case "changed": {
        const { after, before } = r;
        const one = after.length === 1 ? after[0].title : null;
        const level = after[0] ? t.levels[after[0].priority] : "";
        const message =
          r.action === "done"
            ? one ? t.toast.done(one) : t.toast.doneMany(after.length)
            : r.action === "undone"
              ? one ? t.toast.undone(one) : t.toast.undoneMany(after.length)
              : one ? t.toast.priority(one, level) : t.toast.priorityMany(after.length, level);
        if (r.action === "done") forget(after.map((x) => x.id));
        show({ tone: "ok", message, undo: () => putBack(before) });
        break;
      }
      case "focus":
        startTimer(r.task?.id ?? undefined, r.timer ?? tab);
        break;
    }
    refresh();
  }

  async function patch(task: Task, change: Partial<{ title: string; priority: Priority; done: boolean }>) {
    try {
      await api("PATCH", `/api/tasks/${task.id}`, change);
      if (change.done) forget([task.id]);
      if (change.title) show({ tone: "ok", message: t.toast.renamed(change.title), undo: () => api("PATCH", `/api/tasks/${task.id}`, { title: task.title }) });
      refresh();
    } catch (e) {
      error((e as Error).message);
    }
  }

  async function remove(list: Task[]) {
    if (!list.length) return;
    try {
      await api("DELETE", "/api/tasks", { ids: list.map((x) => x.id) });
      deleted(list);
      refresh();
    } catch (e) {
      error((e as Error).message);
    }
  }

  // The focus screens fade in and out.
  const pomodoroView = usePresence(pomodoro.state.focusMode, 320);
  const stopwatchView = usePresence(stopwatch.state.focusMode && !pomodoro.state.focusMode, 320);
  const current = pomodoro.state.taskId === null ? null : (byId.get(pomodoro.state.taskId) ?? null);
  const askTask = pomodoro.state.ask === null ? null : (byId.get(pomodoro.state.ask) ?? null);

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>

      <section className="card grid gap-6 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:items-end">
        <div>
          <p className="text-sm font-medium text-muted">{t.pending}</p>
          <p className="tabular mt-1 text-6xl font-extrabold tracking-tight">{pending.length}</p>
        </div>
        <div className="sm:border-l sm:border-line sm:pl-6">
          <p className="text-sm font-medium text-muted">{t.total}</p>
          <p className="tabular mt-1 text-6xl font-extrabold tracking-tight text-ink/35">{tasks.length}</p>
        </div>
        <div className="space-y-2 sm:pb-2">
          <div className="flex flex-wrap justify-between gap-2 text-sm text-muted">
            <span>{t.progress(done.length, pct)}</span>
            {urgent > 0 && (
              <span className="font-semibold text-danger">
                {urgent} {t.urgent.toLowerCase()}
              </span>
            )}
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/70">
            {/* scaleX, not width: it moves on the GPU. */}
            <div className="h-full origin-left rounded-full bg-accent-strong transition-transform duration-500" style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="card">
          <h2 className="mb-4 text-xl font-bold tracking-tight">{t.addTitle}</h2>
          <VoiceBox<TaskSayResult> lang={lang} url="/api/tasks/say" texts={t.voice} onResult={onResult} onError={error} />
          <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-muted">
            <span className="h-px flex-1 bg-line" />
            {t.byHand}
            <span className="h-px flex-1 bg-line" />
          </div>
          <NewTask
            lang={lang}
            onError={error}
            onAdded={(task) => {
              show({ tone: "ok", message: t.toast.added(task.title), undo: () => api("DELETE", `/api/tasks/${task.id}`) });
              refresh();
            }}
          />
        </section>

        <section className="card">
          <h2 className="mb-3 flex items-baseline justify-between text-xl font-bold tracking-tight">
            <span>{t.listTitle}</span>
            <span className="tabular text-sm font-medium text-muted">{pending.length}</span>
          </h2>
          {!tasks.length ? (
            <p className="py-6 text-center text-sm text-muted">{t.emptyAll}</p>
          ) : (
            <div className="-mr-2 pr-2 lg:max-h-[620px] lg:overflow-y-auto">
              {!pending.length && <p className="py-4 text-center text-sm text-muted">{t.emptyPending}</p>}
              <ul className="divide-y divide-line">
                {pending.map((x) => (
                  <TaskRow
                    key={x.id}
                    lang={lang}
                    task={x}
                    timer={tab}
                    focused={(pomodoro.state.taskId === x.id && !pomodoro.resting) || (stopwatch.state.taskId === x.id && !stopwatch.resting)}
                    onPatch={patch}
                    onDelete={() => remove([x])}
                    onFocus={() => startTimer(x.id)}
                  />
                ))}
              </ul>
              {done.length > 0 && <DoneList lang={lang} tasks={done} onPatch={patch} onDelete={(list) => remove(list)} />}
            </div>
          )}
        </section>

        <TimerCard lang={lang} tab={tab} onTab={setTab} pomodoro={pomodoro} stopwatch={stopwatch} tasks={tasks} onDone={(task) => patch(task, { done: true })} />
      </div>

      {pomodoroView.mounted && (
        <PomodoroFocus lang={lang} pomodoro={pomodoro} task={current} askTask={askTask} leaving={pomodoroView.leaving} onFinished={(task) => patch(task, { done: true })} />
      )}
      {stopwatchView.mounted && <StopwatchFocus lang={lang} stopwatch={stopwatch} tasks={tasks} leaving={stopwatchView.leaving} onDone={(task) => patch(task, { done: true })} />}

      <Toast lang={lang} toast={toast} close={close} onUndone={refresh} onError={error} />
    </div>
  );
}

function NewTask({ lang, onAdded, onError }: { lang: Lang; onAdded: (task: Task) => void; onError: (m: string) => void }) {
  const t = dict(lang).tasks;
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      const { tasks } = await api<{ tasks: Task[] }>("POST", "/api/tasks", { items: [{ title: title.trim(), priority }] });
      onAdded(tasks[0]);
      setTitle("");
      setPriority("normal");
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} className="space-y-3">
      <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.newPlaceholder} aria-label={t.newPlaceholder} maxLength={300} />
      <Segmented
        label={t.priority}
        value={priority}
        onChange={setPriority}
        options={[
          { value: "high", label: t.levels.high, on: "bg-danger/15", text: "text-danger" },
          { value: "normal", label: t.levels.normal },
          { value: "low", label: t.levels.low, on: "bg-line", text: "text-ink" },
        ]}
      />
      <button className="btn btn-primary w-full !py-3 text-base" disabled={!title.trim() || busy}>
        {t.add}
      </button>
    </form>
  );
}

type RowProps = {
  lang: Lang;
  task: Task;
  timer?: Timer;
  focused?: boolean;
  onPatch: (task: Task, change: Partial<{ title: string; priority: Priority; done: boolean }>) => void;
  onDelete: () => void;
  onFocus?: () => void;
};

function TaskRow({ lang, task, timer = "pomodoro", focused, onPatch, onDelete, onFocus }: RowProps) {
  const t = dict(lang).tasks;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  // Ticking off or deleting: the check pops in, then the row slides away and its space closes.
  const { leaving, leave } = useLeaving();
  const [ticked, setTicked] = useState(task.done);

  function save() {
    setEditing(false);
    const clean = title.trim();
    if (clean && clean !== task.title) onPatch(task, { title: clean });
    else setTitle(task.title);
  }

  return (
    <li className="row-collapse anim-in" data-leaving={leaving}>
      <div className={`group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors duration-300 ${focused ? "bg-accent-soft/70" : ""}`}>
      <button
        onClick={() => {
          setTicked(!task.done);
          leave(() => onPatch(task, { done: !task.done }));
        }}
        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition active:scale-90 ${ticked ? "border-accent-strong bg-accent-strong text-[#fff]" : "border-ink/25 hover:border-accent-strong"}`}
        aria-label={task.done ? t.markPending(task.title) : t.markDone(task.title)}
        aria-pressed={task.done}
      >
        {ticked && (
          <svg viewBox="0 0 24 24" className="anim-pop h-3 w-3" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </button>
      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            className="input !py-1.5"
            value={title}
            autoFocus
            maxLength={300}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") {
                setTitle(task.title);
                setEditing(false);
              }
            }}
          />
        ) : (
          <button onClick={() => !task.done && setEditing(true)} className="block w-full text-left" title={task.done ? undefined : t.edit} disabled={task.done}>
            <span className={`block break-words font-medium leading-snug ${task.done ? "text-muted line-through" : ""}`}>{task.title}</span>
            {(task.pomodoros > 0 || task.seconds > 0) && (
              <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted">
                {task.pomodoros > 0 && (
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-strong" />
                    {t.pomodoros(task.pomodoros)}
                  </span>
                )}
                {task.seconds > 0 && (
                  <span className="flex items-center gap-1">
                    <ClockIcon />
                    {t.spent(duration(task.seconds))}
                  </span>
                )}
              </span>
            )}
          </button>
        )}
      </div>
      {!task.done && (
        <button
          onClick={() => onPatch(task, { priority: NEXT[task.priority] })}
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold transition active:scale-90 ${PILL[task.priority]} ${task.priority === "normal" ? "opacity-0 focus:opacity-100 group-hover:opacity-100" : ""}`}
          title={t.cyclePriority}
          aria-label={`${t.priority}: ${t.levels[task.priority]}. ${t.cyclePriority}`}
        >
          {t.levels[task.priority]}
        </button>
      )}
      {onFocus && (
        <button
          onClick={onFocus}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink/50 transition hover:bg-accent hover:text-accent-ink active:scale-90"
          aria-label={timer === "stopwatch" ? t.timeOn(task.title) : t.focusOn(task.title)}
          title={timer === "stopwatch" ? t.timeOn(task.title) : t.focusOn(task.title)}
        >
          <PlayIcon className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        onClick={() => leave(onDelete)}
        className="rounded-md px-1.5 text-lg leading-none text-muted opacity-60 transition hover:text-danger active:scale-90 group-hover:opacity-100"
        aria-label={t.delete(task.title)}
      >
        ×
      </button>
      </div>
    </li>
  );
}

function DoneList({ lang, tasks, onPatch, onDelete }: { lang: Lang; tasks: Task[]; onPatch: RowProps["onPatch"]; onDelete: (list: Task[]) => void }) {
  const t = dict(lang).tasks;
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2 px-2">
        <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted transition hover:text-ink" aria-expanded={open}>
          <svg viewBox="0 0 24 24" className={`h-3 w-3 transition-transform duration-300 ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M9 6l6 6-6 6" />
          </svg>
          {t.doneTitle(tasks.length)}
        </button>
        <button onClick={() => onDelete(tasks)} className="text-xs font-semibold text-muted transition hover:text-danger active:scale-95">
          {t.clearDone}
        </button>
      </div>
      {/* Opens and closes by sliding (grid rows 0fr ↔ 1fr) and fading. */}
      <div inert={!open} className={`grid transition-[grid-template-rows,opacity] duration-300 ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">
          <ul className="mt-1 divide-y divide-line">
            {tasks.map((x) => (
              <TaskRow key={x.id} lang={lang} task={x} onPatch={onPatch} onDelete={() => onDelete([x])} />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2M10 2h4" />
    </svg>
  );
}
