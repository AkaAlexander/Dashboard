import { voiceBridge } from "@/lib/voice-bridge";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Starts or stops a dictation from the page (double Shift inside it), only when Voice Flow is not running. */
export async function POST() {
  const result = await voiceBridge().toggle();
  return Response.json({ ok: result === "ok", result });
}
