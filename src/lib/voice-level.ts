// Pure pieces of the dictation link (see voice-bridge.ts), kept apart so they can be tested.

export type VoiceState = "idle" | "recording" | "working";

/** Handy logs which tray icon it shows, and that names its state exactly. Other lines give null. */
export function handyState(line: string): VoiceState | null {
  if (!line.includes("[handy_app_lib::tray]")) return null;
  if (line.includes("tray_recording")) return "recording";
  if (line.includes("tray_transcribing")) return "working";
  if (line.includes("tray_idle")) return "idle";
  return null;
}

export type LevelMemory = { loudest: number; level: number };

const SILENCE = 0.006; // Peaks below this are background noise.
const QUIETEST_VOICE = 0.04; // Never amplify more than this, or noise would look like speech.

/**
 * Turns the microphone peak (0–1, about 30 times a second) into how loud the voice is, 0–1. It adapts to how loud
 * you speak, so a quiet microphone still moves the carrot; it rises fast and falls slowly.
 */
export function voiceLevel(peak: number, m: LevelMemory): number {
  m.loudest = Math.max(Math.max(peak, QUIETEST_VOICE), (m.loudest || QUIETEST_VOICE) * 0.985);
  const level = Math.pow(Math.max(0, Math.min(1, (peak - SILENCE) / (m.loudest - SILENCE))), 0.7);
  m.level += (level - m.level) * (level > m.level ? 0.5 : 0.15);
  return Math.max(0, Math.min(1, m.level));
}

/** Double Shift: two Shift presses in a row, with nothing in between, within this time. */
export const DOUBLE_TAP_MS = 400;

export type TapMemory = { last: number };

/** Feed every keydown; returns true when it completes a double Shift. */
export function doubleShift(key: string, repeat: boolean, now: number, m: TapMemory): boolean {
  if (key !== "Shift") {
    m.last = 0;
    return false;
  }
  if (repeat) return false;
  if (m.last && now - m.last <= DOUBLE_TAP_MS) {
    m.last = 0;
    return true;
  }
  m.last = now;
  return false;
}
