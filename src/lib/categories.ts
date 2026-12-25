/** A type is for money going out (expense) or coming in (income). */
export type Kind = "expense" | "income";
export const KINDS = ["expense", "income"] as const;
export const isKind = (v: unknown): v is Kind => v === "expense" || v === "income";

type Seed = { name: string; color: string; keywords: string[] };

/** Starting expense types. Keywords are matched without accents and also in plural ("cafés" → "cafe"). */
export const DEFAULT_CATEGORIES: Seed[] = [
  {
    name: "Supermercado",
    color: "#10b981",
    keywords: ["super", "supermercado", "mercadona", "lidl", "carrefour", "aldi", "alcampo", "eroski", "consum", "hipercor", "bonpreu", "la compra", "fruteria", "carniceria", "pescaderia", "panaderia", "pan", "leche", "fruta"],
  },
  {
    name: "Restaurantes",
    color: "#f59e0b",
    keywords: ["restaurante", "bar", "cafe", "cafeteria", "cena", "comida fuera", "comer fuera", "menu", "tapas", "pizza", "hamburguesa", "burger", "kebab", "sushi", "glovo", "just eat", "uber eats", "desayuno", "almuerzo", "cerveza", "cana"],
  },
  {
    name: "Transporte",
    color: "#3b82f6",
    keywords: ["transporte", "metro", "bus", "autobus", "taxi", "uber", "cabify", "tren", "renfe", "billete", "abono", "parking", "aparcamiento", "peaje", "avion", "vuelo", "bici"],
  },
  {
    name: "Gasolina",
    color: "#ef4444",
    keywords: ["gasolina", "gasoil", "gasoleo", "diesel", "gasolinera", "repostar", "combustible", "carburante"],
  },
  {
    name: "Hogar",
    color: "#8b5cf6",
    keywords: ["hogar", "casa", "alquiler", "hipoteca", "ikea", "leroy merlin", "ferreteria", "mueble", "limpieza", "bricolaje"],
  },
  {
    name: "Facturas",
    color: "#64748b",
    keywords: ["factura", "luz", "agua", "gas", "internet", "fibra", "movil", "telefono", "seguro", "comunidad", "impuesto"],
  },
  {
    name: "Ocio",
    color: "#ec4899",
    keywords: ["ocio", "cine", "concierto", "entrada", "teatro", "museo", "copa", "discoteca", "juego", "videojuego", "steam", "libro", "viaje", "hotel"],
  },
  {
    name: "Salud",
    color: "#14b8a6",
    keywords: ["salud", "farmacia", "medico", "dentista", "gimnasio", "gym", "fisio", "fisioterapeuta", "optica", "medicina", "medicamento"],
  },
  {
    name: "Ropa",
    color: "#a855f7",
    keywords: ["ropa", "zapato", "zapatilla", "zara", "primark", "h&m", "mango", "pull and bear", "decathlon", "camiseta", "pantalon", "abrigo"],
  },
  {
    name: "Suscripciones",
    color: "#0ea5e9",
    keywords: ["suscripcion", "netflix", "spotify", "hbo", "max", "disney", "amazon prime", "prime video", "youtube premium", "icloud", "chatgpt", "claude"],
  },
  { name: "Otros", color: "#94a3b8", keywords: ["otros", "varios"] },
];

/** Starting income types. Saying one of them is not enough to make it income: it takes "cobré", "me han pagado", "got paid"… */
export const DEFAULT_INCOME: Seed[] = [
  { name: "Nómina", color: "#16a34a", keywords: ["nomina", "sueldo", "salario", "paga extra", "paga", "finiquito"] },
  { name: "Extras", color: "#0d9488", keywords: ["extra", "extras", "freelance", "trabajo", "encargo", "clases", "propina", "bonus"] },
  { name: "Ventas", color: "#65a30d", keywords: ["venta", "wallapop", "vinted", "vendi", "vendido"] },
  { name: "Devoluciones", color: "#0891b2", keywords: ["devolucion", "reembolso", "hacienda", "renta", "bizum"] },
  { name: "Regalos", color: "#d97706", keywords: ["regalo", "cumpleanos", "herencia"] },
  { name: "Otros ingresos", color: "#78716c", keywords: ["otros ingresos", "intereses"] },
];

/** Colors offered when creating a category. */
export const PALETTE = ["#10b981", "#f59e0b", "#3b82f6", "#ef4444", "#8b5cf6", "#64748b", "#ec4899", "#14b8a6", "#a855f7", "#0ea5e9", "#84cc16", "#f97316", "#94a3b8"];

/** Shown for records whose category is still being asked. */
export const UNCATEGORIZED = { name: "Sin tipo", color: "#cbd5e1" };

/** English names and keywords for the built-in types, keyed by their stored (Spanish) name. */
export const ENGLISH: Record<string, { name: string; keywords: string[] }> = {
  Supermercado: { name: "Groceries", keywords: ["groceries", "grocery", "supermarket", "grocery store", "market", "bakery", "butcher", "bread", "milk", "fruit", "the shopping"] },
  Restaurantes: { name: "Restaurants", keywords: ["restaurant", "restaurants", "bar", "pub", "coffee", "cafe", "dinner", "lunch", "breakfast", "brunch", "takeaway", "takeout", "eating out", "beer", "drinks"] },
  Transporte: { name: "Transport", keywords: ["transport", "bus", "train", "subway", "underground", "tube", "taxi", "cab", "ticket", "parking", "toll", "flight", "plane"] },
  Gasolina: { name: "Gas", keywords: ["gas", "petrol", "fuel", "diesel", "gas station", "filling up"] },
  Hogar: { name: "Home", keywords: ["home", "house", "rent", "mortgage", "furniture", "hardware store", "cleaning"] },
  Facturas: { name: "Bills", keywords: ["bill", "bills", "electricity", "power", "water bill", "gas bill", "phone", "mobile", "insurance", "utilities", "tax"] },
  Ocio: { name: "Entertainment", keywords: ["entertainment", "fun", "movies", "movie", "cinema", "concert", "tickets", "theater", "theatre", "museum", "game", "games", "book", "books", "trip", "travel"] },
  Salud: { name: "Health", keywords: ["health", "pharmacy", "drugstore", "doctor", "dentist", "gym", "physio", "medicine", "glasses"] },
  Ropa: { name: "Clothes", keywords: ["clothes", "clothing", "shoes", "sneakers", "trainers", "shirt", "t-shirt", "jeans", "trousers", "pants", "jacket", "coat"] },
  Suscripciones: { name: "Subscriptions", keywords: ["subscription", "subscriptions"] },
  Otros: { name: "Other", keywords: ["other", "misc", "miscellaneous"] },
  Nómina: { name: "Salary", keywords: ["salary", "paycheck", "pay check", "wage", "wages", "pay"] },
  Extras: { name: "Side income", keywords: ["side job", "side gig", "gig", "freelance", "extra", "tips", "tip", "bonus", "lessons"] },
  Ventas: { name: "Sales", keywords: ["sale", "sales", "sold", "ebay", "selling"] },
  Devoluciones: { name: "Refunds", keywords: ["refund", "refunds", "tax refund", "tax return", "reimbursement", "money back"] },
  Regalos: { name: "Gifts", keywords: ["gift", "gifts", "present", "birthday"] },
  "Otros ingresos": { name: "Other income", keywords: ["other income", "interest"] },
};

export const UNCATEGORIZED_NAME = { es: "Sin tipo", en: "Uncategorized" } as const;

/** A type's name in the chosen language: built-in types are translated, your own are shown as you wrote them. */
export function categoryName(name: string, lang: "es" | "en"): string {
  return lang === "en" ? (ENGLISH[name]?.name ?? name) : name;
}

/**
 * The keywords the parser uses. In English the built-in types also get their English words, and a
 * Spanish keyword that means something else in English is dropped ("gas": bills in Spanish, fuel in English).
 */
export function withLanguageKeywords<T extends { name: string; keywords: string[] }>(cats: T[], lang: "es" | "en"): T[] {
  if (lang === "es") return cats;
  const owner = new Map<string, string>();
  for (const [es, en] of Object.entries(ENGLISH)) for (const k of [en.name.toLowerCase(), ...en.keywords]) owner.set(k, es);
  return cats.map((c) => {
    const en = ENGLISH[c.name];
    const own = c.keywords.filter((k) => !owner.has(k) || owner.get(k) === c.name);
    return { ...c, keywords: en ? [en.name.toLowerCase(), ...en.keywords, ...own] : own };
  });
}
