import "server-only";
import { createTasks, deleteTasks, getTask, listTasks, updateTask, type Task } from "./db";
import { dict, type Lang } from "./i18n";
import { interpretTask, type Timer } from "./task-parse";

/** What happened to the to-do list, with what the client needs to undo it. */
export type TaskSayResult =
  | { kind: "added"; tasks: Task[] }
  | { kind: "deleted"; tasks: Task[] }
  | { kind: "changed"; action: "done" | "undone" | "priority"; before: Task[]; after: Task[] }
  | { kind: "focus"; task: Task | null; timer: Timer | null }
  | { kind: "none"; reason: string };

export async function sayTask(text: string, lang: Lang): Promise<TaskSayResult> {
  const tasks = await listTasks();
  const cmd = interpretTask(text, tasks);
  const t = dict(lang).tasks;
  switch (cmd.kind) {
    case "none":
      return { kind: "none", reason: cmd.reason === "notFound" ? dict(lang).errors.noTarget : t.notUnderstood };
    case "add":
      return { kind: "added", tasks: await createTasks(cmd.items.map((x) => ({ ...x, said: text.trim() }))) };
    case "delete":
      if (!cmd.ids.length) return { kind: "none", reason: t.noneDone };
      return { kind: "deleted", tasks: await deleteTasks(cmd.ids) };
    case "focus":
      return { kind: "focus", task: cmd.id === null ? null : await getTask(cmd.id), timer: cmd.timer };
    default: {
      const before = tasks.filter((x) => cmd.ids.includes(x.id));
      const change = cmd.kind === "priority" ? { priority: cmd.priority } : { done: cmd.kind === "done" };
      const after = (await Promise.all(before.map((x) => updateTask(x.id, change)))).filter((x): x is Task => x !== null);
      return { kind: "changed", action: cmd.kind, before, after };
    }
  }
}
