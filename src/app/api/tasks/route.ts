import { z } from "zod";
import { handle } from "@/lib/api";
import { createTasks, deleteTasks } from "@/lib/db";
import { PRIORITIES } from "@/lib/task-parse";

export const runtime = "nodejs";

const Item = z.object({
  title: z.string().trim().min(1).max(300),
  priority: z.enum(PRIORITIES).default("normal"),
  said: z.string().max(500).nullable().optional(),
  // Kept when restoring after "Deshacer".
  doneAt: z.string().max(40).nullable().optional(),
  pomodoros: z.number().int().min(0).max(10_000).optional(),
  seconds: z.number().int().min(0).max(100_000_000).optional(),
  createdAt: z.string().max(40).optional(),
});

/** Adds tasks by hand, or puts back the ones just deleted. */
export async function POST(req: Request) {
  return handle(req, z.object({ items: z.array(Item).min(1).max(200) }), async ({ items }) => ({ tasks: await createTasks(items) }));
}

/** Deletes several tasks at once ("Borrar hechas"); the answer has them, to undo. */
export async function DELETE(req: Request) {
  return handle(req, z.object({ ids: z.array(z.number().int().positive()).min(1).max(1000) }), async ({ ids }) => ({ tasks: await deleteTasks(ids) }));
}
