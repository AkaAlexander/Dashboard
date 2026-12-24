import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { dict } from "./i18n";
import { getLang } from "./lang-server";

export const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Cents = z.number().int().min(1).max(100_000_000);
export const Color = z.string().regex(/^#[0-9a-f]{6}$/i);

/** Runs a route handler: validates the body and turns errors into JSON. */
export async function handle<T>(req: Request | null, schema: z.ZodType<T> | null, fn: (body: T) => Promise<unknown>) {
  const t = dict(await getLang()).errors;
  try {
    let body = undefined as T;
    if (req && schema) {
      const parsed = schema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return NextResponse.json({ ok: false, error: t.invalid }, { status: 400 });
      body = parsed.data;
    }
    const result = await fn(body);
    return result instanceof Response ? result : NextResponse.json({ ok: true, ...(result as object) });
  } catch (e) {
    console.error(e);
    const unique = e instanceof Error && /UNIQUE/i.test(e.message);
    return NextResponse.json(
      { ok: false, error: unique ? t.duplicate : t.failed },
      { status: unique ? 409 : 500 },
    );
  }
}

export const notFound = async () => NextResponse.json({ ok: false, error: dict(await getLang()).errors.notFound }, { status: 404 });

export function idOf(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}
