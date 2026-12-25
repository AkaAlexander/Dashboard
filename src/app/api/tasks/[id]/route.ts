import { z } from "zod";
import { handle, idOf, notFound } from "@/lib/api";
import { deleteTasks, updateTask } from "@/lib/db";
import { PRIORITIES } from "@/lib/task-parse";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const Patch = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  priority: z.enum(PRIORITIES).optional(),
  done: z.boolean().optional(),
  /** An exact date, to undo a change. */
  doneAt: z.string().max(40).nullable().optional(),
  pomodoros: z.number().int().min(0).max(10_000).optional(),
  /** One more focus period finished on this task. */
  addPomodoro: z.boolean().optional(),
  seconds: z.number().int().min(0).max(100_000_000).optional(),
  /** Stopwatch time to add to this task. */
  addSeconds: z.number().int().min(1).max(1_000_000).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const id = idOf((await params).id);
  if (!id) return await notFound();
  return handle(req, Patch, async (change) => {
    const task = await updateTask(id, change);
    return task ? { task } : notFound();
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idOf((await params).id);
  if (!id) return await notFound();
  return handle(null, null, async () => {
    const [task] = await deleteTasks([id]);
    return task ? { task } : notFound();
  });
}
