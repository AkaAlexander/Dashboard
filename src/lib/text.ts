/** Lowercase without accents: "Súper" → "super". Used for matching only, never for display. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

type Lang = "es" | "en";

// useGrouping "always": Spanish rules leave 4-digit numbers ungrouped ("1314,44 €"), which reads worse.
const EURO = {
  es: new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" }),
  en: new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }),
};
export const money = (cents: number, lang: Lang = "es") => EURO[lang].format(cents / 100);

/** Dates are plain "YYYY-MM-DD" strings in the user's local calendar. */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function utc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function addDays(date: string, days: number): string {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekday(date: string): number {
  return utc(date).getUTCDay();
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/** "2026-12" → "2026-11" (delta -1) */
export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

const MONTH_NAMES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const DAY_NAMES = {
  es: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export function monthLabel(month: string, lang: Lang = "es"): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[lang][m - 1]} ${y}`;
}

export function dayLabel(date: string, today: string, lang: Lang = "es"): string {
  if (date === today) return lang === "en" ? "Today" : "Hoy";
  if (date === addDays(today, -1)) return lang === "en" ? "Yesterday" : "Ayer";
  const [, m, d] = date.split("-").map(Number);
  const day = DAY_NAMES[lang][weekday(date)];
  return lang === "en" ? `${day}, ${MONTH_NAMES.en[m - 1]} ${d}` : `${day} ${d} de ${MONTH_NAMES.es[m - 1]}`;
}
