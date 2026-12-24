import { z } from "zod";
import { Color, handle, idOf, notFound } from "@/lib/api";
import { deleteCategory, updateCategory } from "@/lib/db";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const Patch = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  color: Color.optional(),
  keywords: z.array(z.string().max(60)).max(200).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const id = idOf((await params).id);
  if (!id) return await notFound();
  return handle(req, Patch, async (c) => {
    const category = await updateCategory(id, c);
    return category ? { category } : notFound();
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idOf((await params).id);
  if (!id) return await notFound();
  return handle(null, null, async () => {
    await deleteCategory(id);
    return {};
  });
}
