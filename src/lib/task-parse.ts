/**
 * Rule-based interpreter for the to-do list, in Spanish and English at once (like parse.ts for money):
 * "comprar pan y llamar al médico", "urgente: pagar el alquiler", "marca comprar pan como hecha",
 * "borra la última", "empieza un pomodoro con el informe", "buy milk and call mum", "mark the report as done".
 * Pure and client-safe: it gets the current tasks and answers with their ids.
 */

export type Priority = "high" | "normal" | "low";
export const PRIORITIES = ["high", "normal", "low"] as const;

export type Timer = "pomodoro" | "stopwatch";
export type TaskLike = { id: number; title: string; done: boolean; createdAt: string };
export type NewTaskItem = { title: string; priority: Priority };

export type TaskCommand =
  | { kind: "add"; items: NewTaskItem[] }
  | { kind: "done" | "undone" | "delete"; ids: number[] }
  | { kind: "priority"; ids: number[]; priority: Priority }
  /** `timer`: the one named ("pomodoro", "cronómetro"), or null for the one chosen on screen. */
  | { kind: "focus"; id: number | null; timer: Timer | null }
  | { kind: "none"; reason: "empty" | "notFound" };

// ---------- text helpers ----------

/**
 * Lowercase without accents, one UTF-16 unit per unit of the original: a match in the folded text
 * can be sliced out of the original, which keeps the user's capitals and accents in the title.
 */
function fold(s: string): string {
  return s
    .split("")
    .map((ch) => {
      const f = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      return f.length === 1 ? f : ch;
    })
    .join("");
}

/** A piece of what was said: the original text and its folded twin, always the same length. */
type Piece = { raw: string; low: string };

const piece = (raw: string): Piece => ({ raw, low: fold(raw) });

function trim(p: Piece): Piece {
  const m = /^[\s,.;:!?¡¿"'«»-]*([\s\S]*?)[\s,.;:!?¡¿"'«»-]*$/.exec(p.low)!;
  const start = p.low.indexOf(m[1]);
  return { raw: p.raw.slice(start, start + m[1].length), low: m[1] };
}

/** Cuts a regex match (at the start or the end) off a piece. */
function cut(p: Piece, re: RegExp): { rest: Piece; match: RegExpExecArray } | null {
  const m = re.exec(p.low);
  if (!m) return null;
  const rest = m.index === 0 ? sliceP(p, m[0].length) : sliceP(p, 0, m.index);
  return { rest: trim(rest), match: m };
}

const sliceP = (p: Piece, a: number, b?: number): Piece => ({ raw: p.raw.slice(a, b), low: p.low.slice(a, b) });

const words = (list: string[]) => list.map((w) => w.replace(/ /g, "\\s+")).join("|");

// ---------- priorities ----------

const HIGH = ["urgente", "urgentes", "importante", "importantes", "prioritario", "prioritaria", "prioridad alta", "alta prioridad", "muy importante", "urgent", "important", "asap", "high priority", "top priority"];
const LOW = ["prioridad baja", "baja prioridad", "sin prisa", "no es urgente", "no urgente", "cuando pueda", "cuando tenga tiempo", "algun dia", "low priority", "not urgent", "no rush", "whenever", "someday", "some day"];
const NORMAL = ["prioridad normal", "prioridad media", "normal priority", "medium priority"];
/** After "como" / "as" / "a" / "to" a single level word is enough: "márcala como alta". */
const LEVEL: Record<string, Priority> = { alta: "high", alto: "high", high: "high", baja: "low", bajo: "low", low: "low", normal: "normal", media: "normal", medio: "normal", medium: "normal" };

function priorityOf(s: string): Priority | null {
  const w = s.replace(/^(?:prioridad|priority)\s+/, "").replace(/\s+(?:priority|prioridad)$/, "");
  if (HIGH.includes(s)) return "high";
  if (LOW.includes(s)) return "low";
  if (NORMAL.includes(s)) return "normal";
  return LEVEL[w] ?? null;
}

const LEAD_PRIORITY = new RegExp(`^(?:${words(HIGH)}|${words(LOW)})\\s*[:,-]?\\s+`);
const TAIL_PRIORITY = new RegExp(`(?:^|\\s+)(?:(?:que\\s+)?es\\s+|it'?s\\s+|is\\s+|con\\s+|with\\s+|de\\s+)?(?:${words(HIGH)}|${words(LOW)}|${words(NORMAL)})$`);
const ONLY_PRIORITY = new RegExp(`^(?:y\\s+|and\\s+)?(?:(?:que\\s+)?es\\s+|it'?s\\s+|con\\s+|with\\s+)?(?:${words(HIGH)}|${words(LOW)}|${words(NORMAL)})$`);

/** Takes the priority words out of a task: "urgente: pagar el alquiler" → high, "pagar el alquiler". */
function takePriority(p: Piece): { rest: Piece; priority: Priority | null } {
  let priority: Priority | null = null;
  let rest = p;
  const lead = cut(rest, LEAD_PRIORITY);
  if (lead) {
    priority = priorityOf(lead.match[0].replace(/[\s:,-]+$/, "").trim());
    rest = lead.rest;
  }
  const tail = cut(rest, TAIL_PRIORITY);
  if (tail && tail.rest.low) {
    const said = tail.match[0].trim().replace(/^(?:(?:que\s+)?es|it'?s|is|con|with|de)\s+/, "");
    priority = priorityOf(said.replace(/\s+/g, " ")) ?? priority;
    rest = tail.rest;
  }
  return { rest, priority };
}

// ---------- adding ----------

/** Words that only introduce the task: "añade", "tengo que", "remind me to"… */
const ADD_LEAD = new RegExp(
  `^(?:${words([
    "vale", "oye", "ok", "okay", "por favor", "porfa", "please", "hey",
    "añademe", "anademe", "añade", "anade", "añadir", "agrega", "agregar", "apuntame", "apunta", "apuntar", "anotame", "anota", "anotar",
    "nueva tarea", "tarea nueva", "otra tarea", "una tarea", "la tarea", "tarea", "tareas",
    "recuerdame que tengo que", "recuerdame que hay que", "recuerdame que", "recuerdame", "acuerdate de", "que no se me olvide", "no olvidar",
    "tengo que", "hay que", "tendria que", "deberia", "necesito",
    "add", "new task", "another task", "a task", "task", "to-do",
    "remind me to", "remind me", "i need to", "i have to", "i must", "i should", "need to", "have to", "remember to", "don't forget to", "dont forget to",
  ])})(?:\\s+|\\s*[:,]\\s*|$)`,
);
const ADD_TAIL = new RegExp(
  `\\s+(?:${words(["a la lista de tareas", "a la lista", "a mi lista", "a mis tareas", "a las tareas", "en la lista", "en mis tareas", "to the list", "to my list", "to my to-do list", "to my todo list", "to the to-do list", "to my tasks", "on my list", "on the list"])})$`,
);

/** Nouns that look like Spanish infinitives (they end in -ar, -er, -ir). */
const NOT_VERBS = new Set([
  "azucar", "lugar", "hogar", "collar", "mujer", "taller", "alquiler", "militar", "familiar", "particular", "popular", "similar", "titular",
  "celular", "pilar", "altar", "dolar", "ayer", "placer", "cancer", "caracter", "super", "master", "poster", "router", "laser", "cluster",
  "hamster", "mercader", "alfiler", "elixir", "bazar", "hangar", "manjar", "billar", "solar", "lunar", "polar", "radar", "nectar", "jaguar",
  "cadaver", "souvenir", "par", "mar", "bar", "ser", "ir",
]);
const ENGLISH_VERBS = new Set(
  ("buy call pay send email text book clean fix write read finish review prepare pick take make do check cancel renew order return " +
    "schedule study update wash water walk go get ask reply answer print sign submit file organize organise plan cook visit meet learn " +
    "practice practise tidy sort bring drop collect move change charge find look feed iron hoover vacuum mop dust paint repair install " +
    "download upload backup back post ship pack unpack open close start stop try test try book reserve confirm remind tell phone ring " +
    "message pick-up renew recycle shop grab write fill top transfer") .split(/\s+/),
);

/** "y" / "and" separates two tasks when a new verb follows: "comprar pan y llamar al médico", not "pan y leche". */
function verbAhead(word: string): boolean {
  if (ENGLISH_VERBS.has(word)) return true;
  const base = word.replace(/(?:se|le|les|la|las|lo|los|me|te|nos)$/, "");
  return /^[a-zñ]{2,}(?:ar|er|ir)$/.test(base) && !NOT_VERBS.has(word) && !NOT_VERBS.has(base);
}

function split(p: Piece): Piece[] {
  // Hard breaks: ";", new lines, ". " and ", " (not the comma inside "1,5").
  const out: Piece[] = [];
  const hard = /\s*(?:[;\n]|\.(?=\s|$)|,(?!\d))\s*|\s+(?:y|e|and)\s+(?:tambien|luego|despues|ademas|also|then)\s+/g;
  let from = 0;
  for (const m of p.low.matchAll(hard)) {
    out.push(sliceP(p, from, m.index));
    from = m.index! + m[0].length;
  }
  out.push(sliceP(p, from));
  // Soft breaks: "y" / "e" / "and" before a verb.
  return out.flatMap((part) => {
    const pieces: Piece[] = [];
    let start = 0;
    for (const m of part.low.matchAll(/\s+(?:y|e|and)\s+([\p{L}'-]+)/gu)) {
      if (!verbAhead(m[1])) continue;
      pieces.push(sliceP(part, start, m.index));
      start = m.index! + m[0].length - m[1].length;
    }
    pieces.push(sliceP(part, start));
    return pieces;
  });
}

function stripLead(p: Piece): Piece {
  let rest = trim(p);
  for (let i = 0; i < 6; i++) {
    const c = cut(rest, ADD_LEAD);
    if (!c) break;
    rest = c.rest;
  }
  return rest;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Comprar pan, llamar al médico y pagar el alquiler (urgente)" → three tasks. */
export function parseNewTasks(text: string): NewTaskItem[] {
  const all = stripLead(piece(text));
  const items: NewTaskItem[] = [];
  for (const part of split(all)) {
    let p = stripLead(part);
    if (!p.low) continue;
    // "…, es urgente": a piece that is only a priority goes to the task before it.
    if (ONLY_PRIORITY.test(p.low) && items.length) {
      items[items.length - 1].priority = priorityOf(p.low.replace(/^(?:y|and)\s+/, "").replace(/^(?:(?:que\s+)?es|it'?s|con|with)\s+/, "")) ?? "high";
      continue;
    }
    const tail = cut(p, ADD_TAIL);
    if (tail) p = tail.rest;
    const { rest, priority } = takePriority(p);
    const title = trim(rest).raw.replace(/\s+/g, " ");
    if (!title) continue;
    items.push({ title: capital(title), priority: priority ?? "normal" });
  }
  return items;
}

// ---------- finding a task ----------

const LAST = new Set([
  "la ultima", "la ultima tarea", "ultima", "ultima tarea", "el ultimo", "lo ultimo", "la ultima que he puesto", "la ultima que he apuntado",
  "esa", "eso", "esta", "esto", "la", "lo", "the last one", "last one", "the last task", "last task", "the last", "last", "that", "that one", "it", "this", "this one",
]);
const ARTICLE = /^(?:(?:la|una|mi|esa|esta)\s+tarea\s+(?:de\s+|que\s+)?|(?:the|my|that)\s+task\s+(?:to\s+|of\s+)?|task\s+|tarea\s+|(?:la|lo|el)\s+de\s+|the\s+one\s+(?:to|about|with)\s+|the\s+|my\s+)/;
const TARGET_TAIL = /\s+(?:de\s+la\s+lista|de\s+mi\s+lista|de\s+mis\s+tareas|de\s+las\s+tareas|from\s+the\s+list|from\s+my\s+list|from\s+my\s+tasks|off\s+my\s+list|off\s+the\s+list)$/;
const STOPWORDS = new Set(["de", "del", "la", "el", "los", "las", "un", "una", "al", "a", "en", "y", "con", "por", "para", "que", "lo", "mi", "mis", "the", "a", "an", "to", "of", "for", "on", "in", "my", "and", "with", "at"]);

const tokens = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOPWORDS.has(w));
const sameWord = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

type Prefer = "pending" | "done" | "any";

function cleanTarget(s: string): string {
  let t = s.trim().replace(TARGET_TAIL, "");
  for (let i = 0; i < 3; i++) t = t.replace(ARTICLE, "");
  return t.trim();
}

const newest = (a: TaskLike, b: TaskLike) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : b.id - a.id);

/** How well a task title answers what was said: 3 exact, 2 one contains the other, else the share of words in common. */
function score(title: string, target: string): number {
  const t = fold(title).trim();
  if (t === target) return 3;
  if (t.includes(target) || (target.length >= 4 && target.includes(t))) return 2;
  const want = tokens(target);
  if (!want.length) return 0;
  const have = tokens(t);
  const hits = want.filter((w) => have.some((h) => sameWord(w, h))).length;
  return hits / want.length;
}

function best(target: string, tasks: TaskLike[], prefer: Prefer): { task: TaskLike; score: number } | null {
  const clean = cleanTarget(target);
  if (!clean) return null;
  const pool = prefer === "any" ? tasks : tasks.filter((t) => t.done === (prefer === "done"));
  if (LAST.has(clean)) {
    const [last] = [...(pool.length ? pool : tasks)].sort(newest);
    return last ? { task: last, score: 3 } : null;
  }
  for (const list of prefer === "any" ? [tasks] : [pool, tasks]) {
    const ranked = list
      .map((task) => ({ task, score: score(task.title, clean) }))
      .filter((x) => x.score >= 0.5)
      .sort((a, b) => b.score - a.score || newest(a.task, b.task));
    if (ranked.length) return ranked[0];
  }
  return null;
}

/** One task or several ("comprar pan y llamar al médico"); null when something does not match. */
export function findTasks(target: string, tasks: TaskLike[], prefer: Prefer): number[] | null {
  const whole = best(target, tasks, prefer);
  if (whole?.score === 3) return [whole.task.id];
  // "comprar pan y llamar al médico": several tasks when every part names a different one.
  const parts = target.split(/\s*,\s*|\s+(?:y|e|and)\s+/).filter(Boolean);
  if (parts.length > 1) {
    const found = parts.map((p) => best(p, tasks, prefer));
    const ids = [...new Set(found.map((f) => f?.task.id))];
    if (found.every((f) => f && f.score >= 1) && ids.length === parts.length) return ids as number[];
  }
  return whole ? [whole.task.id] : null;
}

// ---------- commands ----------

const DONE_WORDS = ["hecha", "hecho", "hechas", "hechos", "completada", "completado", "completadas", "completados", "terminada", "terminado", "terminadas", "terminados", "acabada", "acabado", "acabadas", "lista", "listo", "listas", "done", "complete", "completed", "finished"];
const PENDING_WORDS = ["pendiente", "pendientes", "no hecha", "no hecho", "sin hacer", "por hacer", "not done", "undone", "pending", "to do", "todo", "incomplete", "open"];
const LEADS = /^(?:(?:vale|oye|ok|okay|bueno|pues|venga|por favor|porfa|please|hey|so|now|y|and)[\s,]+)+/;

const r = (s: string) => new RegExp(s);
const DELETE_DONE = r(`^(?:borra|borrar|elimina|eliminar|quita|quitar|limpia|limpiar|vacia|clear|delete|remove)\\s+(?:todas\\s+)?(?:las\\s+)?(?:tareas\\s+)?(?:${words(DONE_WORDS)})(?:\\s+tasks|\\s+ones|\\s+items)?$|^(?:clear|delete|remove)\\s+(?:all\\s+)?(?:the\\s+)?(?:done|completed|finished)(?:\\s+tasks|\\s+ones|\\s+items)?$`);
const DELETE = /^(?:borra(?:la|lo|las|los)?|borrar|elimina(?:la|lo|las|los)?|eliminar|delete)\b\s*(.*)$/;
/** "quita la mancha del sofá", "remove the stain" can be tasks: a command only when that task exists. */
const DELETE_SOFT = /^(?:quita(?:la|lo)?|quitar|remove|erase|drop)\b\s*(.*)$/;
const MARK = /^(?:marca(?:la|lo|las|los)?|marcar|pon(?:la|lo|las|los)?|deja(?:la|lo)?|mark|set|make)\b\s*/;

/** "mark reply to Martha's email as done": the last "como" / "as" / "to" followed by a known word splits it. */
function markParts(low: string): { target: string; kind: "done" | "undone" | null; level: Priority | null } | null {
  const verb = MARK.exec(low);
  if (!verb) return null;
  const rest = low.slice(verb[0].length);
  for (const sep of [...rest.matchAll(/(?:^|\s+)(?:como|as|a|en|to)\s+/g)].reverse()) {
    const what = rest.slice(sep.index! + sep[0].length);
    const kind = DONE_WORDS.includes(what) ? "done" : PENDING_WORDS.includes(what) ? "undone" : null;
    const level = kind ? null : priorityOf(what);
    if (kind || level) return { target: rest.slice(0, sep.index), kind, level };
  }
  return null;
}
const DONE_VERB = /^(?:ya\s+)?(?:he\s+)?(?:terminado|acabado|hecho|completado|termine|acabe|hice|tachado|tacha(?:la|lo)?|check\s+off|tick\s+off|cross\s+off|i\s+(?:have\s+|'ve\s+)?(?:finished|completed|done|did)|i've\s+(?:finished|completed|done)|finished|completed)\b\s*(.*)$/;
/** Also imperatives, which are tasks too ("finish the report"): a command only when that task exists. */
const DONE_SOFT = /^(?:completa(?:la|lo)?|termina(?:la|lo)?|acaba(?:la|lo)?|complete|finish)\b\s*(.*)$/;
const DONE_TAIL = r(`^(.+?)\\s+(?:ya\\s+)?(?:esta|estan|is|are)\\s+(?:${words(DONE_WORDS)})$|^(?:ya\\s+)?(?:esta|estan)\\s+(?:${words(DONE_WORDS)})\\s+(.+)$`);
const UNDONE_VERB = /^(?:desmarca(?:la|lo)?|desmarcar|reabre(?:la|lo)?|reabrir|recupera(?:la|lo)?|uncheck|untick|reopen|restore|unmark)\b\s*(.*)$/;
const STOPWATCH = /^(?:empieza|empezar|empiezo|inicia|iniciar|arranca|arrancar|comienza|comenzar|activa|activar|pon(?:me)?|lanza|start|begin|launch|run)\s+(?:un\s+|el\s+|a\s+|the\s+|my\s+)?(?:cronometro|stopwatch)(?:\s+(?:con|en|de|para|sobre|on|with|for)\s+(.+))?$|^(?:cronometro|stopwatch|cronometrame|cronometra|time\s+me)(?:\s+(?:en|con|on|with|for|while)\s+(.+))?$/;
const FOCUS = /^(?:empieza|empezar|empiezo|inicia|iniciar|arranca|arrancar|comienza|comenzar|activa|activar|pon(?:me)?|lanza|start|begin|launch|run)\s+(?:un\s+|el\s+|una\s+|a\s+|the\s+|my\s+)?(?:pomodoro|modo\s+foco|foco|temporizador|focus\s+mode|focus\s+session|focus|timer|concentracion)(?:\s+(?:con|en|de|para|sobre|on|with|for)\s+(.+))?$|^(?:foco|focus|centrarme|concentrarme|me\s+centro|me\s+concentro|pomodoro)(?:\s+(?:en|con|on|with|for)\s+(.+))?$|^(?:modo\s+foco|focus\s+mode)$/;
const PRIORITY_CHANGE = /^(?:cambia|cambiar|pon|ponle|sube|subele|baja|bajale|set|change|raise|lower)\s+(?:la\s+|the\s+)?(?:prioridad|priority)\s+(?:de|a|of)\s+(.+?)(?:\s+(?:a|en|to)\s+(.+))?$/;

/** What was said → a command. "notFound" means a command whose task is not on the list. */
export function interpretTask(text: string, tasks: TaskLike[]): TaskCommand {
  const p = trim(piece(text));
  const low = p.low.replace(LEADS, "").replace(/\s+/g, " ");
  if (!low) return { kind: "none", reason: "empty" };
  const missing = { kind: "none", reason: "notFound" } as const;
  const find = (target: string, prefer: Prefer) => findTasks(target || "la ultima", tasks, prefer);

  if (DELETE_DONE.test(low)) return { kind: "delete", ids: tasks.filter((t) => t.done).map((t) => t.id) };

  let m = STOPWATCH.exec(low);
  const named: Timer | null = m ? "stopwatch" : /\bpomodoro\b/.test(low) ? "pomodoro" : null;
  if (m || (m = FOCUS.exec(low))) {
    const target = m[1] ?? m[2];
    if (!target) return { kind: "focus", id: null, timer: named };
    const ids = find(target, "pending");
    return ids ? { kind: "focus", id: ids[0], timer: named } : missing;
  }

  if ((m = PRIORITY_CHANGE.exec(low))) {
    const verb = low.split(" ")[0];
    const level = m[2] ? priorityOf(m[2]) : /^(?:sube|subele|raise)$/.test(verb) ? "high" : /^(?:baja|bajale|lower)$/.test(verb) ? "low" : null;
    const ids = find(m[1], "pending");
    if (level && ids) return { kind: "priority", ids, priority: level };
    if (level) return missing;
  }

  const mark = markParts(low);
  if (mark) {
    const { target, kind, level } = mark;
    const ids = find(target, kind === "undone" ? "done" : kind === "done" ? "pending" : "any");
    if (!ids) return missing;
    return level ? { kind: "priority", ids, priority: level } : { kind: kind!, ids };
  }

  if ((m = UNDONE_VERB.exec(low))) {
    const ids = find(m[1], "done");
    return ids ? { kind: "undone", ids } : missing;
  }

  if ((m = DELETE.exec(low))) {
    const ids = find(m[1], "any");
    return ids ? { kind: "delete", ids } : missing;
  }

  if ((m = DONE_VERB.exec(low))) {
    const ids = find(m[1], "pending");
    return ids ? { kind: "done", ids } : missing;
  }

  // Only commands when that task exists; otherwise they are new tasks ("comprar pan ya está hecho").
  if ((m = DELETE_SOFT.exec(low)) && m[1]) {
    const ids = findTasks(m[1], tasks, "any");
    if (ids) return { kind: "delete", ids };
  }
  if ((m = DONE_SOFT.exec(low)) && m[1]) {
    const ids = findTasks(m[1], tasks, "pending");
    if (ids) return { kind: "done", ids };
  }
  if ((m = DONE_TAIL.exec(low))) {
    const ids = findTasks(m[1] ?? m[2], tasks, "pending");
    if (ids) return { kind: "done", ids };
  }

  const items = parseNewTasks(text);
  return items.length ? { kind: "add", items } : { kind: "none", reason: "empty" };
}
