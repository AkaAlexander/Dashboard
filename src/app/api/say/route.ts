import { z } from "zod";
import { DateStr, handle } from "@/lib/api";
import { getLang } from "@/lib/lang-server";
import { say } from "@/lib/say";

export const runtime = "nodejs";

const Body = z.object({ text: z.string().trim().min(1).max(500), today: DateStr, asking: z.number().int().positive().optional() });

/** What you said (or typed) → expenses added, deleted or changed. */
export async function POST(req: Request) {
  return handle(req, Body, async ({ text, today, asking }) => ({ result: await say(text, today, await getLang(), asking) }));
}
