import { z } from "zod";
import { Cents, DateStr, handle } from "@/lib/api";
import { createExpenses } from "@/lib/db";
import { KINDS } from "@/lib/categories";

export const runtime = "nodejs";

const Item = z.object({
  kind: z.enum(KINDS).default("expense"),
  amountCents: Cents,
  categoryId: z.number().int().positive().nullable(),
  concept: z.string().trim().max(200),
  said: z.string().max(500).nullable().default(null),
  date: DateStr,
  createdAt: z.string().max(40).optional(), // kept when restoring after "Deshacer"
});

/** Adds expenses or income by hand, or puts back the ones just deleted. */
export async function POST(req: Request) {
  return handle(req, z.object({ items: z.array(Item).min(1).max(50) }), async ({ items }) => ({
    expenses: await createExpenses(items),
  }));
}
