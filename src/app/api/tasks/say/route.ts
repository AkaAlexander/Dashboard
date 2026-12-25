import { z } from "zod";
import { handle } from "@/lib/api";
import { getLang } from "@/lib/lang-server";
import { sayTask } from "@/lib/task-say";

export const runtime = "nodejs";

const Body = z.object({ text: z.string().trim().min(1).max(500) });

/** What you said (or typed) → tasks added, done, deleted, re-prioritized, or a focus session. */
export async function POST(req: Request) {
  return handle(req, Body, async ({ text }) => ({ result: await sayTask(text, await getLang()) }));
}
