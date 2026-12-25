import { NextResponse, type NextRequest } from "next/server";

/**
 * Protects the API (it changes your expenses) from other websites
 * open in your browser:
 * - Host: locally only localhost is served, so a website cannot pose as 127.0.0.1 and read the answers
 *   (DNS rebinding). On Vercel, or with ALLOWED_HOSTS, those domains are accepted too.
 * - Origin: requests that change something must come from the app itself (CSRF).
 */
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function hostnameOf(host: string): string {
  return host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.replace(/:\d+$/, "");
}

export function middleware(req: NextRequest) {
  // Pages: "?lang=en" / "?lang=es" chooses the language (handy for links and screenshots).
  if (!req.nextUrl.pathname.startsWith("/api/")) {
    // "?theme=dark" / "?theme=light" the same way.
    const params = req.nextUrl.searchParams;
    const chosen = [
      ["lang", params.get("lang"), ["es", "en"]],
      ["theme", params.get("theme"), ["light", "dark"]],
    ].filter(([, value, allowed]) => (allowed as string[]).includes(value as string)) as [string, string][];
    if (!chosen.length) return NextResponse.next();
    // No redirect (it would switch 127.0.0.1 for localhost and lose the cookie): this request already
    // renders with that choice, and the cookie keeps it for the next ones.
    for (const [name, value] of chosen) req.cookies.set(name, value);
    const res = NextResponse.next({ request: { headers: req.headers } });
    for (const [name, value] of chosen) res.cookies.set(name, value, { path: "/", maxAge: 31536000, sameSite: "lax" });
    return res;
  }

  const host = req.headers.get("host") ?? "";
  const name = hostnameOf(host).toLowerCase();
  const allowed = (process.env.ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (!LOCAL.has(name) && !process.env.VERCEL && !allowed.includes(name)) {
    return NextResponse.json({ ok: false, error: "Host no permitido." }, { status: 403 });
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    let sameOrigin = false;
    try {
      sameOrigin = origin !== null && new URL(origin).host === host;
    } catch {}
    // Browsers always send Origin on these requests; without it, it can only be a non-browser client.
    const browser = req.headers.get("sec-fetch-site") !== null;
    if (origin ? !sameOrigin : browser) {
      return NextResponse.json({ ok: false, error: "Origen no permitido." }, { status: 403 });
    }
  }
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*", "/", "/ajustes", "/tareas"] };
