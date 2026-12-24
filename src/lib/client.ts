/** Calls the app's API and throws the error message it returns (already in the chosen language). */
const fallback = () => (document.documentElement.lang === "en" ? "Something went wrong." : "Algo ha fallado.");

export async function api<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ ok: false, error: fallback() }));
  if (!res.ok || !data.ok) throw new Error(data.error ?? fallback());
  return data as T;
}

/** "12,50" / "12.5" / "12 €" → 1250 cents, or null. */
export function parseCents(s: string): number | null {
  const clean = s.replace(/[€\s]/g, "");
  if (!/^\d+([.,]\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean.replace(",", ".")) * 100);
  return cents > 0 ? cents : null;
}
