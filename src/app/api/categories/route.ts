import { z } from "zod";
import { Color, handle } from "@/lib/api";
import { createCategory } from "@/lib/db";
import { KINDS } from "@/lib/categories";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(40),
  color: Color,
  keywords: z.array(z.string().max(60)).max(200).default([]),
  kind: z.enum(KINDS).default("expense"),
});

export async function POST(req: Request) {
  return handle(req, Body, async (c) => ({ category: await createCategory(c) }));
}
