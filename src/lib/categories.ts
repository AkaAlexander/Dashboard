/** Starting categories. Keywords are matched without accents and also in plural ("cafés" → "cafe"). */
export const DEFAULT_CATEGORIES: { name: string; color: string; keywords: string[] }[] = [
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

/** Colors offered when creating a category. */
export const PALETTE = ["#10b981", "#f59e0b", "#3b82f6", "#ef4444", "#8b5cf6", "#64748b", "#ec4899", "#14b8a6", "#a855f7", "#0ea5e9", "#84cc16", "#f97316", "#94a3b8"];

/** Shown for expenses whose category is still being asked. */
export const UNCATEGORIZED = { name: "Sin tipo", color: "#cbd5e1" };
