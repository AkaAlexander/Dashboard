import "server-only";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, openSync, readSync, closeSync, statSync } from "node:fs";
import path from "node:path";
import { helperScript } from "./voice-helper";
import { handyState, voiceLevel, type VoiceState, type LevelMemory } from "./voice-level";

/**
 * Connects the Dashboard to the dictation on this PC, without changing Voice Flow:
 *
 * - Knows when you dictate by following Handy's log (the same file Voice Flow reads), and how loud from the
 *   microphone meter Windows keeps. Pages get `{ state, level, voiceFlow }` through /api/voice/events.
 * - While at least one Dashboard page is on screen, the bar of a running Voice Flow is hidden (Voice Flow keeps
 *   running and dictating; its double Shift still works). When the last page goes, the bar comes back.
 * - Without Voice Flow, the page can start and stop a dictation itself (double Shift inside the page): it tells
 *   Handy, starting it hidden first if needed.
 *
 * Windows only; elsewhere it simply reports "idle" and does nothing.
 */

export type VoiceMessage = { state: VoiceState; level: number; voiceFlow: boolean };
type Listener = (m: VoiceMessage) => void;

const LOCAL = process.env.LOCALAPPDATA ?? "";
/** Settings may use Windows %VARIABLES%, like Voice Flow's. */
const setting = (name: string, fallback: string) => (process.env[name] || fallback).replace(/%([^%]+)%/g, (all, v: string) => process.env[v] ?? all);
const HANDY_EXE = setting("HANDY_EXE", path.join(LOCAL, "Handy", "handy.exe"));
const HANDY_LOG = setting("HANDY_LOG", path.join(LOCAL, "com.pais.handy", "logs", "handy.log"));
const OLLAMA_URL = setting("OLLAMA_URL", "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_EXE = setting("OLLAMA_EXE", path.join(LOCAL, "Programs", "Ollama", "ollama.exe"));
/** A page that reloads or changes route reconnects at once: wait this long before giving the bar back. */
const GRACE_MS = 1500;

class Bridge {
  private listeners = new Set<Listener>();
  private helper: ChildProcess | null = null;
  private state: VoiceState = "idle";
  private level = 0;
  private memory: LevelMemory = { loudest: 0, level: 0 };
  private voiceFlow = false;
  private logPos = -1;
  private partial = "";
  private poll: ReturnType<typeof setInterval> | null = null;
  private release: ReturnType<typeof setTimeout> | null = null;
  private hidden = false;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    if (this.release) clearTimeout(this.release);
    this.release = null;
    this.start();
    if (!this.hidden) {
      this.hidden = true;
      this.command("hide");
    }
    fn(this.message());
    return () => {
      this.listeners.delete(fn);
      if (this.listeners.size === 0) {
        if (this.release) clearTimeout(this.release);
        this.release = setTimeout(() => {
          if (this.listeners.size > 0) return;
          this.hidden = false;
          this.command("show");
        }, GRACE_MS);
      }
    };
  }

  /** Starts or stops a dictation from the page. Only when Voice Flow is not running: it already listens for double Shift. */
  async toggle(): Promise<"ok" | "voiceFlow" | "noHandy"> {
    this.start();
    if (this.voiceFlow) return "voiceFlow";
    if (!existsSync(HANDY_EXE)) return "noHandy";
    if (!(await running("handy"))) {
      this.command("guard");
      spawn(HANDY_EXE, ["--start-hidden"], { detached: true, stdio: "ignore" }).unref();
      await sleep(2500); // Until it takes commands.
    }
    if (this.state === "idle") void ensureOllama(); // The cleanup runs on Ollama.
    spawn(HANDY_EXE, ["--toggle-post-process"], { detached: true, stdio: "ignore" }).unref();
    return "ok";
  }

  private message(): VoiceMessage {
    return { state: this.state, level: Math.round(this.level * 1000) / 1000, voiceFlow: this.voiceFlow };
  }

  private broadcast() {
    const m = this.message();
    for (const fn of this.listeners) fn(m);
  }

  private start() {
    if (process.platform !== "win32") return;
    if (!this.poll) {
      this.poll = setInterval(() => this.readLog(), 100);
      this.poll.unref?.();
    }
    if (this.helper) return;
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", helperScript()], {
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    });
    child.on("error", () => {});
    child.stdin?.on("error", () => {});
    this.helper = child;
    let buffer = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      buffer += chunk;
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        this.onHelperLine(buffer.slice(0, i).trim());
        buffer = buffer.slice(i + 1);
      }
    });
    child.on("exit", () => {
      if (this.helper === child) this.helper = null;
    });
    if (this.hidden) this.command("hide");
    if (this.state === "recording") this.command("levels on");
  }

  /** Gives the bar back and ends the helper (a hot reload replaces this bridge). */
  dispose() {
    if (this.poll) clearInterval(this.poll);
    if (this.release) clearTimeout(this.release);
    this.command("show");
    this.helper?.stdin?.end();
    this.helper = null;
    this.listeners.clear();
  }

  private command(line: string) {
    this.helper?.stdin?.write(line + "\n");
  }

  private onHelperLine(line: string) {
    if (line.startsWith("vf ")) {
      this.voiceFlow = line === "vf 1";
      this.broadcast();
    } else if (line.startsWith("lv ") && this.state === "recording") {
      this.level = voiceLevel(Number(line.slice(3)) || 0, this.memory);
      this.broadcast();
    }
  }

  private readLog() {
    let size: number;
    try {
      size = statSync(HANDY_LOG).size;
    } catch {
      return;
    }
    if (this.logPos < 0 || size < this.logPos) {
      // First look (old lines do not count) or a new log file.
      this.logPos = this.logPos < 0 ? size : 0;
      this.partial = "";
      if (this.logPos === size) return;
    }
    if (size === this.logPos) return;
    const fd = openSync(HANDY_LOG, "r");
    try {
      const buf = Buffer.alloc(Math.min(size - this.logPos, 1 << 20));
      const read = readSync(fd, buf, 0, buf.length, this.logPos);
      this.logPos += read;
      const text = this.partial + buf.subarray(0, read).toString("utf8");
      const end = text.lastIndexOf("\n") + 1;
      this.partial = text.slice(end);
      let latest: VoiceState | null = null;
      for (const line of text.slice(0, end).split("\n")) latest = handyState(line) ?? latest;
      if (latest && latest !== this.state) this.setState(latest);
    } finally {
      closeSync(fd);
    }
  }

  private setState(next: VoiceState) {
    const was = this.state;
    this.state = next;
    if (next === "recording") {
      this.memory = { loudest: 0, level: 0 };
      this.command("levels on");
    } else if (was === "recording") {
      this.command("levels off");
      this.level = 0;
    }
    this.broadcast();
  }
}

async function running(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    const p = spawn("tasklist", ["/FI", `IMAGENAME eq ${name}.exe`, "/NH"], { windowsHide: true });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => resolve(out.toLowerCase().includes(`${name}.exe`)));
    p.on("error", () => resolve(false));
  });
}

async function ensureOllama() {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/version`, { signal: AbortSignal.timeout(1000) });
    if (res.ok) return;
  } catch {}
  if (existsSync(OLLAMA_EXE)) spawn(OLLAMA_EXE, ["serve"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One bridge per server. In development a hot reload brings a new Bridge class: the old bridge gives the bar back
// and is replaced, so no helper is left behind.
const g = globalThis as unknown as { dashboardVoiceBridge?: { dispose?: () => void } };
export function voiceBridge(): Bridge {
  if (!(g.dashboardVoiceBridge instanceof Bridge)) {
    g.dashboardVoiceBridge?.dispose?.();
    g.dashboardVoiceBridge = new Bridge();
  }
  return g.dashboardVoiceBridge as Bridge;
}

