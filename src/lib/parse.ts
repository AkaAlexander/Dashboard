/**
 * Turns what you say into a command, in Spanish or English:
 * "12,50 en el súper y 30 de gasolina", "cobré 1.800 de nómina", "borra el último", "no, eran 15",
 * "12.50 at the supermarket and 30 for gas", "got paid 1,800", "delete the last one", "no, it was 15".
 * Rule-based on purpose: free, instant and predictable, with no AI involved.
 * Works on text from Voice Flow (numbers already as digits) and on spoken numbers in words.
 * Both vocabularies are always active; `lang` only decides how "1,200" / "1.200" are read
 * and the language of the messages.
 */
import { addDays, daysInMonth, normalize, weekday } from "./text";

export type Lang = "es" | "en";

export type Kind = "expense" | "income";

/** `kind` missing means expense. */
export type CategoryLike = { id: number; name: string; keywords: string[]; kind?: Kind };

export type ParsedExpense = {
  kind: Kind;
  amount: number; // euros, 2 decimals
  categoryId: number | null; // null: unknown, the app asks
  concept: string;
  date: string;
};

export type Target = {
  count: number; // how many, newest first
  categoryId: number | null;
  text: string | null; // words to find in the concept ("zara")
  date: string | null;
  kind: Kind | null; // "el último ingreso" / "the last expense"; null: either
};

export type Change = { amount?: number; categoryId?: number; date?: string };

export type Command =
  | { kind: "add"; items: ParsedExpense[] }
  | { kind: "delete"; target: Target }
  | { kind: "update"; target: Target; change: Change }
  | { kind: "none"; reason: string };

type Tok = { raw: string; norm: string; num?: number; words?: boolean; used?: boolean };

const TOKEN_RE = /\d+(?:[.,]\d+)*|[\p{L}\p{M}&'’]+|[€$,;.:!?\n]/gu;

/**
 * Spanish: "12,50" → 12.5 · "1.200" → 1200 · "1.200,50" → 1200.5 · "12.5" → 12.5
 * English: "12.50" → 12.5 · "1,200" → 1200 · "1,200.50" → 1200.5 · "12,5" → 12.5
 */
export function toNumber(s: string, lang: Lang = "es"): number {
  if (lang === "en") {
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ""));
    return Number(s.replace(",", "."));
  }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  return Number(s.replace(",", "."));
}

function tokenize(text: string, lang: Lang): Tok[] {
  return [...text.matchAll(TOKEN_RE)].map(([raw]) =>
    /^\d/.test(raw) ? { raw, norm: raw, num: toNumber(raw, lang) } : { raw, norm: normalize(raw).replace(/’/g, "'") },
  );
}

// ---------- numbers said in words ----------

const UNITS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18,
  diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const HUNDREDS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};
const ONE = new Set(["un", "uno", "una", "one"]);

const CURRENCY = new Set(["euro", "euros", "eur", "€", "pavo", "pavos", "pela", "pelas", "eurillos", "pavitos", "buck", "bucks", "dollar", "dollars", "quid"]);
const CENTS = new Set(["centimo", "centimos", "cent", "cents", "cts"]);
const HALF = new Set(["medio", "media", "half"]);

function readNumber(t: Tok[], i: number): { value: number; end: number } | null {
  let total = 0;
  let cur = 0;
  let j = i;
  let last: "none" | "hundreds" | "tens" | "units" | "mil" = "none";
  while (j < t.length) {
    const w = t[j].norm;
    // English "two hundred (and) fifty": "hundred" multiplies, "and" may follow it.
    if (w === "hundred" && (last === "none" || last === "units" || last === "mil") && cur % 100 < 10) {
      cur = cur - (cur % 100) + ((cur % 100) || 1) * 100;
      last = "hundreds";
      j++;
      if (t[j]?.norm === "and" && t[j + 1] && (t[j + 1].norm in UNITS || t[j + 1].norm in TENS)) j++;
      continue;
    }
    if (w in HUNDREDS && (last === "none" || last === "mil")) {
      cur += HUNDREDS[w];
      last = "hundreds";
      j++;
    } else if (w in TENS && last !== "tens" && last !== "units") {
      cur += TENS[w];
      last = "tens";
      j++;
      const unit = t[j + 1]?.norm;
      if (t[j]?.norm === "y" && unit !== undefined && UNITS[unit] > 0 && UNITS[unit] < 10) {
        cur += UNITS[unit];
        last = "units";
        j += 2;
      } else if (UNITS[t[j]?.norm ?? ""] > 0 && UNITS[t[j].norm] < 10) {
        // English "twenty five" ("twenty-five" arrives split at the hyphen)
        cur += UNITS[t[j].norm];
        last = "units";
        j++;
      }
    } else if (w in UNITS && last !== "tens" && last !== "units") {
      // "un"/"una" is a number only in "un euro", "un mil…": otherwise it is an article ("una cena").
      if (last === "none" && ONE.has(w) && !CURRENCY.has(t[j + 1]?.norm ?? "") && !["mil", "hundred", "thousand"].includes(t[j + 1]?.norm ?? "")) break;
      cur += UNITS[w];
      last = "units";
      j++;
    } else if ((w === "mil" || w === "thousand") && last !== "mil") {
      total += (cur || 1) * 1000;
      cur = 0;
      last = "mil";
      j++;
    } else break;
  }
  return last === "none" ? null : { value: total + cur, end: j };
}

function wordNumbers(t: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < t.length; ) {
    const n = t[i].num === undefined ? readNumber(t, i) : null;
    if (n) {
      out.push({ raw: t.slice(i, n.end).map((x) => x.raw).join(" "), norm: String(n.value), num: n.value, words: true });
      i = n.end;
    } else out.push(t[i++]);
  }
  return out;
}

// ---------- dates ----------

const WEEKDAYS: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
const MONTHS: Record<string, number> = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, setiembre: 8,
  octubre: 9, noviembre: 10, diciembre: 11,
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9,
  november: 10, december: 11,
};
const ORDINAL = new Set(["st", "nd", "rd", "th"]);

type Mark = { start: number; end: number };
type DateMark = Mark & { date: string };
type AmountMark = Mark & { value: number; unit: boolean };

/** A day of the month said without month ("el día 5") is this month, or last month if still to come. */
function dayDate(today: string, day: number, month0: number | null): string {
  let [y, m] = today.split("-").map(Number);
  m -= 1;
  const make = () => `${y}-${String(m + 1).padStart(2, "0")}-${String(Math.min(day, daysInMonth(y, m))).padStart(2, "0")}`;
  if (month0 === null) {
    if (make() > today) [y, m] = m === 0 ? [y - 1, 11] : [y, m - 1];
  } else {
    m = month0;
    if (make() > today) y -= 1;
  }
  return make();
}

function findDates(t: Tok[], today: string): DateMark[] {
  const out: DateMark[] = [];
  const mark = (start: number, end: number, date: string) => {
    for (let k = start; k < end; k++) t[k].used = true;
    out.push({ start, end, date });
  };
  for (let i = 0; i < t.length; i++) {
    if (t[i].used) continue;
    const w = t[i].norm;
    const prev = t[i - 1]?.norm;
    if (w === "hoy" || w === "today") mark(i, i + 1, today);
    else if (w === "anteayer" || w === "antier") mark(i, i + 1, addDays(today, -2));
    else if (w === "ayer") {
      if (prev === "de" && t[i - 2]?.norm === "antes") mark(i - 2, i + 1, addDays(today, -2));
      else mark(i, i + 1, addDays(today, -1));
    } else if (w === "yesterday") {
      // "the day before yesterday"
      if (prev === "before" && t[i - 2]?.norm === "day") mark(t[i - 3]?.norm === "the" ? i - 3 : i - 2, i + 1, addDays(today, -2));
      else mark(i, i + 1, addDays(today, -1));
    } else if (w in WEEKDAYS) {
      let start = i;
      let end = i + 1;
      if (prev === "pasado") start = t[i - 2]?.norm === "el" ? i - 2 : i - 1;
      else if (["el", "este", "on", "last", "this"].includes(prev ?? "")) start = i - 1;
      if (t[i + 1]?.norm === "pasado") end++;
      const back = (weekday(today) - WEEKDAYS[w] + 7) % 7;
      mark(start, end, addDays(today, -back));
    } else if (t[i].num !== undefined && Number.isInteger(t[i].num) && t[i].num! >= 1 && t[i].num! <= 31) {
      // "el día 3", "3 de diciembre", "el 28 de noviembre", "the 3rd", "3rd of December", "December 3"
      let end = i + 1;
      const ordinal = ORDINAL.has(t[end]?.norm ?? "");
      if (ordinal) end++;
      const link = t[end]?.norm === "de" || t[end]?.norm === "of" ? 1 : 0;
      const after = t[end + link]?.norm;
      const monthAfter = after !== undefined && after in MONTHS;
      const monthBefore = prev !== undefined && prev in MONTHS;
      if (prev !== "dia" && !monthAfter && !monthBefore && !ordinal) continue;
      let start = i;
      if (prev === "dia") start = t[i - 2]?.norm === "el" ? i - 2 : i - 1;
      else if (monthBefore) start = t[i - 2]?.norm === "on" ? i - 2 : i - 1;
      else if (prev === "el" || prev === "the") start = t[i - 2]?.norm === "on" ? i - 2 : i - 1;
      if (monthAfter) end += link + 1;
      const month0 = monthAfter ? MONTHS[after!] : monthBefore ? MONTHS[prev!] : null;
      mark(start, end, dayDate(today, t[i].num!, month0));
    }
  }
  return out;
}

// ---------- amounts ----------

function findAmounts(t: Tok[]): AmountMark[] {
  const found: AmountMark[] = [];
  for (let i = 0; i < t.length; i++) {
    const tok = t[i];
    if (tok.used) continue;
    let value: number;
    let j: number;
    let unit = false;
    const at = (k: number) => t[k]?.norm ?? "";
    let start = i;
    if (HALF.has(tok.norm) && CURRENCY.has(at(i + 1))) {
      value = 0.5;
      j = i + 2;
      unit = true;
    } else if (tok.num !== undefined) {
      value = tok.num;
      j = i + 1;
      // "€30", "$30"
      if ((at(i - 1) === "€" || at(i - 1) === "$") && !t[i - 1].used) {
        unit = true;
        start = i - 1;
      }
      // "doce cincuenta" said in words: the second number is the cents.
      const next = t[j];
      if (tok.words && next?.words && next.num! >= 10 && next.num! < 100 && Number.isInteger(value)) {
        value += next.num! / 100;
        j++;
      }
      if (CURRENCY.has(at(j))) {
        unit = true;
        j++;
      } else if (CENTS.has(at(j))) {
        value /= 100;
        unit = true;
        j++;
      }
      const link = at(j);
      const cents = t[j + 1];
      if ((link === "con" || link === "y") && cents?.num !== undefined && !cents.used && Number.isInteger(cents.num) && cents.num < 100 && Number.isInteger(value)) {
        // "12 con 50", "12 euros con 50", "12 euros y 50 céntimos" ("y 50" alone would be a new expense)
        const after = at(j + 2);
        if (link === "con" || CENTS.has(after)) {
          value += cents.num / 100;
          j += 2;
          if (CENTS.has(after)) {
            j++;
            unit = true;
          }
        }
      } else if ((link === "y" || link === "and") && HALF.has(at(j + 1))) {
        value += 0.5;
        j += 2;
      } else if (link === "and" && at(j + 1) === "a" && at(j + 2) === "half") {
        value += 0.5; // "twelve and a half"
        j += 3;
      }
      if (!unit && CURRENCY.has(at(j))) {
        unit = true;
        j++;
      }
    } else continue;
    found.push({ start, end: j, value: Math.round(value * 100) / 100, unit });
    i = j - 1;
  }
  // When some amounts say "euros", a bare number that counts things is part of the description
  // ("2 cafés, 3 euros"); one that stands alone is still an amount ("40 euros y en la farmacia 12").
  const countsThings = (a: AmountMark) => {
    const next = t[a.end]?.norm;
    return next !== undefined && !PUNCT.test(next) && !SEP.has(next) && !STOP.has(next) && !FILLER.has(next);
  };
  const chosen = found.some((a) => a.unit) ? found.filter((a) => a.unit || !countsThings(a)) : found;
  for (const a of chosen) for (let k = a.start; k < a.end; k++) t[k].used = true;
  return chosen.filter((a) => a.value > 0);
}

// ---------- categories and concept ----------

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The category whose longest keyword appears in the text (plurals included). */
export function matchCategory(text: string, cats: CategoryLike[]): number | null {
  const haystack = ` ${normalize(text).replace(/\s+/g, " ")} `;
  let best: { id: number; len: number } | null = null;
  for (const c of cats) {
    for (const kw of [c.name, ...c.keywords].map(normalize)) {
      if (!kw || (best && kw.length <= best.len)) continue;
      if (new RegExp(`\\s${escapeRe(kw)}(?:s|es)?(?=\\s)`).test(haystack)) best = { id: c.id, len: kw.length };
    }
  }
  return best?.id ?? null;
}

const SEP = new Set([",", ";", ".", "!", "?", ":", "\n", "y", "e", "mas", "tambien", "ademas", "luego", "despues", "and", "also", "plus", "then"]);
const FILLER = new Set([
  "me", "he", "has", "ha", "hemos", "han", "gastado", "gastao", "gaste", "gasto", "gastos", "pagado", "pague", "pago",
  "compre", "comprado", "apunta", "apuntame", "anade", "anademe", "pon", "ponme", "mete", "registra", "otro", "otros",
  "otra", "otras", "vale", "ok", "pues", "eh", "bueno", "sobre", "aproximadamente", "unos", "unas",
  "i", "i've", "ive", "spent", "paid", "bought", "have", "got", "just", "add", "log", "put", "another", "about", "around", "some",
  "cobre", "cobrado", "cobrar", "cobramos", "ingrese", "ingresado", "ingresaron", "gane", "ganado", "ganamos", "recibi",
  "recibido", "recibimos", "pagaron", "pagan", "devuelto", "devolvieron", "dado", "dieron", "transferido", "regalado", "regalaron",
  "earned", "received", "was", "been", "get", "getting", "refunded",
]);
const STOP = new Set([
  "de", "del", "en", "el", "la", "los", "las", "al", "a", "un", "una", "por", "para", "con", "que", "y", "e", "lo",
  "the", "an", "on", "at", "for", "in", "of", "to", "from", "with", "my", "it", "its",
]);
const PUNCT = /^[€$,;.:!?\n]$/;

function words(t: Tok[], idx: number[]): Tok[] {
  return idx.map((k) => t[k]).filter((x) => !x.used && !PUNCT.test(x.norm));
}

function conceptOf(toks: Tok[]): string {
  const kept = toks.filter((x) => !FILLER.has(x.norm));
  while (kept.length && STOP.has(kept[0].norm)) kept.shift();
  while (kept.length && STOP.has(kept[kept.length - 1].norm)) kept.pop();
  const text = kept.map((x) => x.raw).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------- expense or income ----------

/** Words that make what follows income: "cobré", "me han pagado", "got paid", "salary"… */
const INCOME_WORDS = new Set([
  "cobre", "cobrado", "cobrar", "cobro", "cobramos", "ingrese", "ingresado", "ingreso", "ingresos", "gane", "ganado",
  "ganamos", "recibi", "recibido", "recibimos", "vendi", "vendido", "nomina", "sueldo", "salario", "devolucion", "reembolso",
  "earned", "earn", "received", "receive", "sold", "income", "salary", "paycheck", "wages", "refund", "refunded",
]);
/** Income only after "me" ("me han pagado", "me devolvieron") or "got"/"was" ("got paid"). */
const TO_ME = new Set(["pagado", "pagaron", "pago", "pagan", "devuelto", "devolvieron", "dado", "dieron", "regalado", "regalaron", "ingresado", "ingresaron", "transferido"]);
const GOT = new Set(["got", "get", "was", "been", "getting"]);
/** Words that make what follows an expense again: "y me gasté 50…". */
const EXPENSE_WORDS = new Set(["gaste", "gastado", "gastao", "pague", "pagado", "compre", "comprado", "spent", "spend", "paid", "bought"]);

function kindOf(t: Tok[], idx: number[]): Kind | null {
  for (const k of idx) {
    const w = t[k].norm;
    const before = [t[k - 1]?.norm, t[k - 2]?.norm];
    if (INCOME_WORDS.has(w)) return "income";
    if (TO_ME.has(w) && before.includes("me")) return "income";
    if ((w === "paid" || w === "refunded") && before.some((b) => b !== undefined && GOT.has(b))) return "income";
    if (EXPENSE_WORDS.has(w)) return "expense";
  }
  return null;
}

const ofKind = (cats: CategoryLike[], kind: Kind) => cats.filter((c) => (c.kind ?? "expense") === kind);

const hasDescription = (t: Tok[], idx: number[]) => words(t, idx).some((x) => !FILLER.has(x.norm) && !STOP.has(x.norm));

// ---------- adding expenses ----------

function parseExpenses(t: Tok[], cats: CategoryLike[], today: string): ParsedExpense[] {
  const dates = findDates(t, today);
  const amounts = findAmounts(t);
  if (!amounts.length) return [];

  // 1. Split at separators ("y", commas…).
  let groups: number[][] = [[]];
  t.forEach((tok, k) => {
    if (!tok.used && SEP.has(tok.norm)) {
      if (groups[groups.length - 1].length) groups.push([]);
    } else groups[groups.length - 1].push(k);
  });
  groups = groups.filter((g) => g.length);
  const amountsIn = (g: number[]) => amounts.filter((a) => g.includes(a.start));

  // 2. A piece without amount belongs to a neighbour: "en el súper, 12 euros" / "12 euros en el súper, que estaba lleno".
  for (let g = 0; g < groups.length; g++) {
    if (amountsIn(groups[g]).length || groups.length === 1) continue;
    const prev = groups[g - 1];
    const next = groups[g + 1];
    const intoNext = !prev || (next && hasDescription(t, prev) && !hasDescription(t, next));
    if (intoNext && next) groups[g + 1] = [...groups[g], ...next];
    else if (prev) groups[g - 1] = [...prev, ...groups[g]];
    groups.splice(g, 1);
    g--;
  }

  // 3. Several amounts in one piece: each takes the words after it ("12 en el súper 30 gasolina"),
  //    or before it when the piece starts with words ("súper 12 gasolina 30").
  const pieces: { idx: number[]; amount: AmountMark }[] = [];
  for (const g of groups) {
    const own = amountsIn(g);
    if (!own.length) continue;
    if (own.length === 1) {
      pieces.push({ idx: g, amount: own[0] });
      continue;
    }
    const startsWithAmount = words(t, g.filter((k) => k < own[0].start)).every((x) => FILLER.has(x.norm) || STOP.has(x.norm));
    own.forEach((a, n) => {
      const from = startsWithAmount ? a.start : n === 0 ? g[0] : own[n - 1].end;
      const to = startsWithAmount ? (own[n + 1]?.start ?? Infinity) : n === own.length - 1 ? Infinity : a.end;
      pieces.push({ idx: g.filter((k) => k >= from && k < to), amount: a });
    });
  }

  // 4. Each piece becomes a record. A date said once carries on to the following ones, and so does
  //    income ("cobré 1.800 de nómina y 200 de extras") until an expense word comes back.
  let carried = today;
  let kind: Kind = "expense";
  return pieces.map(({ idx, amount }) => {
    const date = dates.find((d) => idx.includes(d.start))?.date;
    if (date) carried = date;
    const desc = words(t, idx);
    const said = desc.map((x) => x.norm).join(" ");
    const cue = kindOf(t, idx);
    if (cue) kind = cue;
    // Carried income stops at a clear expense type: "cobré 1.800 y 50 en el súper".
    else if (kind === "income" && matchCategory(said, ofKind(cats, "income")) === null && matchCategory(said, ofKind(cats, "expense")) !== null) kind = "expense";
    const own = ofKind(cats, kind);
    const categoryId = matchCategory(said, own);
    const concept = conceptOf(desc) || own.find((c) => c.id === categoryId)?.name || "";
    return { kind, amount: amount.value, categoryId, concept, date: date ?? carried };
  });
}

// ---------- commands ----------

const DELETE = new Set([
  "borra", "borrar", "borrame", "elimina", "eliminar", "quita", "quitar", "anula", "anular", "suprime",
  "delete", "remove", "erase", "cancel", "scrap",
]);
const UPDATE = new Set([
  "cambia", "cambiar", "cambiame", "corrige", "corregir", "modifica", "modificar", "edita", "editar", "actualiza",
  "change", "fix", "correct", "edit", "update", "modify", "set", "make",
]);
const CORRECTION = new Set(["eran", "era", "es", "son", "fue", "fueron", "mejor", "was", "were", "is", "it's"]);
const NO = new Set(["no", "nope", "actually"]);
const LEAD = new Set(["no", "oye", "vale", "pues", "eh", "perdon", "bueno", "espera", "nope", "actually", "sorry", "wait", "oops", "it", ",", ".", ":", "!"]);
const LAST_WORDS = new Set(["ultimos", "ultimas", "last"]);
const TARGET_WORDS = new Set([
  "ultimo", "ultima", "ultimos", "ultimas", "gasto", "gastos", "anterior", "eso", "esto", "fecha", "importe", "cantidad", "tipo", "categoria", "precio",
  "last", "one", "ones", "expense", "expenses", "previous", "that", "this", "entry", "item", "amount", "date", "type", "category", "price",
  "ingreso", "ingresos", "income", "incomes", "payment",
]);
const TARGET_KIND: Record<string, Kind> = {
  gasto: "expense", gastos: "expense", expense: "expense", expenses: "expense",
  ingreso: "income", ingresos: "income", income: "income", incomes: "income",
};

function parseTarget(t: Tok[], cats: CategoryLike[], today: string): Target {
  let count = 1;
  t.forEach((tok, k) => {
    // "los 2 últimos" / "los últimos 3"
    const near = [t[k - 1]?.norm, t[k + 1]?.norm];
    if (tok.num !== undefined && near.some((w) => w !== undefined && LAST_WORDS.has(w))) {
      count = Math.min(10, Math.max(1, Math.round(tok.num)));
      tok.used = true;
    }
  });
  const date = findDates(t, today)[0]?.date ?? null;
  const kind = t.map((x) => TARGET_KIND[x.norm]).find(Boolean) ?? null;
  const rest = t.filter((x) => !x.used && !PUNCT.test(x.norm) && !TARGET_WORDS.has(x.norm) && !STOP.has(x.norm) && !FILLER.has(x.norm));
  const categoryId = matchCategory(rest.map((x) => x.norm).join(" "), cats);
  const text = categoryId === null && rest.length ? rest.map((x) => x.norm).join(" ") : null;
  return { count, categoryId, text, date, kind };
}

function parseChange(t: Tok[], cats: CategoryLike[], today: string): Change {
  const change: Change = {};
  const date = findDates(t, today)[0];
  if (date) change.date = date.date;
  const amount = findAmounts(t)[0];
  if (amount) change.amount = amount.value;
  const categoryId = matchCategory(words(t, t.map((_, k) => k)).map((x) => x.norm).join(" "), cats);
  if (categoryId !== null) change.categoryId = categoryId;
  return change;
}

const LAST: Target = { count: 1, categoryId: null, text: null, date: null, kind: null };

const REASONS = {
  es: { empty: "No he oído nada.", change: "No he entendido qué quieres cambiar.", amount: (s: string) => `No he encontrado ninguna cantidad en «${s}».` },
  en: { empty: "I didn't hear anything.", change: "I didn't get what you want to change.", amount: (s: string) => `I couldn't find an amount in "${s}".` },
};

export function interpret(text: string, cats: CategoryLike[], today: string, lang: Lang = "es"): Command {
  const reasons = REASONS[lang];
  const t = wordNumbers(tokenize(text, lang));
  if (!t.length) return { kind: "none", reason: reasons.empty };
  let i = 0;
  while (i < t.length && LEAD.has(t[i].norm)) i++;
  const saidNo = NO.has(t[0].norm);
  const verb = t[i]?.norm ?? "";
  const rest = t.slice(i + 1);

  if (DELETE.has(verb)) return { kind: "delete", target: parseTarget(rest, cats, today) };

  if (UPDATE.has(verb) || (saidNo && (CORRECTION.has(verb) || t[i]?.num !== undefined))) {
    let target = LAST;
    let value = CORRECTION.has(verb) ? rest : t.slice(i);
    if (UPDATE.has(verb)) {
      // "cambia <cuál> a <qué>" / "change <which> to <what>": the last "a", "por" or "to" splits them.
      const norms = rest.map((x) => x.norm);
      const split = Math.max(norms.lastIndexOf("a"), norms.lastIndexOf("to"), norms.lastIndexOf("por"));
      if (split >= 0) {
        target = parseTarget(rest.slice(0, split), cats, today);
        value = rest.slice(split + 1);
      } else value = rest;
    }
    const change = parseChange(value, cats, today);
    if (!Object.keys(change).length) return { kind: "none", reason: reasons.change };
    return { kind: "update", target, change };
  }

  const items = parseExpenses(t, cats, today);
  if (!items.length) return { kind: "none", reason: reasons.amount(text.trim()) };
  return { kind: "add", items };
}
