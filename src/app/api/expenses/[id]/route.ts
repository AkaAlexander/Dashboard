import { z } from "zod";
import { Cents, DateStr, handle, idOf, notFound } from "@/lib/api";
import { KINDS } from "@/lib/categories";
import { deleteExpenses, getExpense, learnKeyword, updateExpense } from "@/lib/db";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const Patch = z.object({
  amountCents: Cents.optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  concept: z.string().trim().max(200).optional(),
  date: DateStr.optional(),
  /** Only matters without a category: with one, the record takes the category's kind. */
  kind: z.enum(KINDS).optional(),
  /** Remember the concept as a keyword of the chosen category. */
  learn: z.boolean().optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const id = idOf((await params).id);
  if (!id) return await notFound();
  return handle(req, Patch, async ({ learn, ...change }) => {
    const before = await getExpense(id);
    if (!before) return notFound();
    const expense = await updateExpense(id, change);
    const learned = learn && change.categoryId && expense?.concept ? await learnKeyword(change.categoryId, expense.concept) : null;
    return { before, expense, learned };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idOf((await params).id);
  if (!id) return await notFound();
  return handle(null, null, async () => {
    const [expense] = await deleteExpenses([id]);
    return expense ? { expense } : notFound();
  });
}
