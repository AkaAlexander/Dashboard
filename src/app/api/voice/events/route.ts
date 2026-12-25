import { voiceBridge } from "@/lib/voice-bridge";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The dictation as it happens: `{ state, level, voiceFlow }` as server-sent events. A page keeps this open while it is
 * on screen, and that is what tells the server to keep Voice Flow's bar out of the way.
 */
export async function GET(req: Request) {
  // Only the Dashboard's own pages: another site's EventSource must not count as an open page.
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return new Response(null, { status: 403 });

  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      const off = voiceBridge().subscribe((m) => write(`data: ${JSON.stringify(m)}\n\n`));
      const ping = setInterval(() => write(": ping\n\n"), 15000);
      let stopped = false;
      stop = () => {
        if (stopped) return;
        stopped = true;
        off();
        clearInterval(ping);
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", stop);
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", connection: "keep-alive" },
  });
}
