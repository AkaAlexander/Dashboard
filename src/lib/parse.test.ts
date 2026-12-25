import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES, DEFAULT_INCOME } from "./categories";
import { interpret, matchCategory, toNumber, type Command } from "./parse";

const cats = [
  ...DEFAULT_CATEGORIES.map((c) => ({ ...c, kind: "expense" as const })),
  ...DEFAULT_INCOME.map((c) => ({ ...c, kind: "income" as const })),
].map((c, i) => ({ id: i + 1, ...c }));
const id = (name: string) => cats.find((c) => c.name === name)!.id;
const TODAY = "2026-12-25"; // Friday

function adds(text: string) {
  const cmd = interpret(text, cats, TODAY);
  if (cmd.kind !== "add") throw new Error(`${text} → ${JSON.stringify(cmd)}`);
  if (cmd.items.some((x) => x.kind !== "expense")) throw new Error(`${text} → not all expenses: ${JSON.stringify(cmd)}`);
  return cmd.items.map((x) => [x.amount, cats.find((c) => c.id === x.categoryId)?.name ?? null, x.concept, x.date]);
}

/** [kind, amount, type, concept] for each record. */
function records(text: string, list = cats, lang: "es" | "en" = "es") {
  const cmd = interpret(text, list, TODAY, lang);
  if (cmd.kind !== "add") throw new Error(`${text} → ${JSON.stringify(cmd)}`);
  return cmd.items.map((x) => [x.kind, x.amount, cats.find((c) => c.id === x.categoryId)?.name ?? null, x.concept]);
}

describe("toNumber", () => {
  it.each([
    ["12,50", 12.5],
    ["12.5", 12.5],
    ["1.200", 1200],
    ["1.200,50", 1200.5],
    ["7", 7],
  ])("%s → %d", (s, n) => expect(toNumber(s)).toBe(n));
});

describe("adding expenses", () => {
  it.each([
    // As Voice Flow writes it
    ["12,50 en el supermercado", [[12.5, "Supermercado", "Supermercado", TODAY]]],
    ["12,50 € en Mercadona", [[12.5, "Supermercado", "Mercadona", TODAY]]],
    ["Me he gastado 20 euros en gasolina.", [[20, "Gasolina", "Gasolina", TODAY]]],
    ["30 de gasolina", [[30, "Gasolina", "Gasolina", TODAY]]],
    ["Gasolina 45", [[45, "Gasolina", "Gasolina", TODAY]]],
    ["Netflix 13,99", [[13.99, "Suscripciones", "Netflix", TODAY]]],
    ["Dos cafés, 3,40 euros", [[3.4, "Restaurantes", "Dos cafés", TODAY]]],
    ["1.200 de alquiler", [[1200, "Hogar", "Alquiler", TODAY]]],
    // Several at once
    [
      "10 de gasolina y 5 de café",
      [
        [10, "Gasolina", "Gasolina", TODAY],
        [5, "Restaurantes", "Café", TODAY],
      ],
    ],
    [
      "12,50 en el súper, 30 de gasolina y 8 en el cine",
      [
        [12.5, "Supermercado", "Súper", TODAY],
        [30, "Gasolina", "Gasolina", TODAY],
        [8, "Ocio", "Cine", TODAY],
      ],
    ],
    [
      "En el súper, 40 euros, y en la farmacia 12",
      [
        [40, "Supermercado", "Súper", TODAY],
        [12, "Salud", "Farmacia", TODAY],
      ],
    ],
    // Numbers in words (typed or browser dictation)
    ["doce con cincuenta en el súper", [[12.5, "Supermercado", "Súper", TODAY]]],
    ["doce cincuenta de gasolina", [[12.5, "Gasolina", "Gasolina", TODAY]]],
    ["treinta y cinco euros en Zara", [[35, "Ropa", "Zara", TODAY]]],
    ["veinte pavos de cena", [[20, "Restaurantes", "Cena", TODAY]]],
    ["un euro y medio de pan", [[1.5, "Supermercado", "Pan", TODAY]]],
    ["doscientos cincuenta de luz", [[250, "Facturas", "Luz", TODAY]]],
    ["12 euros con 30 en el bus", [[12.3, "Transporte", "Bus", TODAY]]],
    ["50 céntimos de parking", [[0.5, "Transporte", "Parking", TODAY]]],
    // Dates
    ["ayer 25 en el restaurante", [[25, "Restaurantes", "Restaurante", "2026-12-24"]]],
    ["el lunes 60 de gasolina", [[60, "Gasolina", "Gasolina", "2026-12-21"]]],
    ["el día 3, 15 de farmacia", [[15, "Salud", "Farmacia", "2026-12-03"]]],
    ["el 28 de noviembre 90 de luz", [[90, "Facturas", "Luz", "2026-11-28"]]],
    ["antes de ayer 9 de cine", [[9, "Ocio", "Cine", "2026-12-23"]]],
    [
      "ayer 10 de taxi y 4 de café",
      [
        [10, "Transporte", "Taxi", "2026-12-24"],
        [4, "Restaurantes", "Café", "2026-12-24"],
      ],
    ],
    // Unknown category: the app will ask
    ["15 euros en Cortefiel", [[15, null, "Cortefiel", TODAY]]],
    ["una cena de 30", [[30, "Restaurantes", "Cena", TODAY]]],
  ])("%s", (text, expected) => expect(adds(text)).toEqual(expected));

  it("says when there is no amount", () => {
    expect(interpret("en el supermercado", cats, TODAY).kind).toBe("none");
  });
});

describe("commands", () => {
  const cmd = (text: string): Command => interpret(text, cats, TODAY);

  it.each([
    ["borra el último", { count: 1, categoryId: null, text: null, date: null, kind: null }],
    ["Borra el último gasto.", { count: 1, categoryId: null, text: null, date: null, kind: "expense" }],
    ["elimina los dos últimos", { count: 2, categoryId: null, text: null, date: null, kind: null }],
    ["borra el de gasolina", { count: 1, categoryId: id("Gasolina"), text: null, date: null, kind: null }],
    ["quita el del súper de ayer", { count: 1, categoryId: id("Supermercado"), text: null, date: "2026-12-24", kind: null }],
    ["borra el de Cortefiel", { count: 1, categoryId: null, text: "cortefiel", date: null, kind: null }],
  ])("delete: %s", (text, target) => expect(cmd(text)).toEqual({ kind: "delete", target }));

  it.each([
    ["cambia el último a 15", { count: 1, categoryId: null, text: null, date: null, kind: null }, { amount: 15 }],
    ["cambia el último a restaurantes", { count: 1, categoryId: null, text: null, date: null, kind: null }, { categoryId: id("Restaurantes") }],
    ["cambia el de gasolina de ayer a 40 euros", { count: 1, categoryId: id("Gasolina"), text: null, date: "2026-12-24", kind: null }, { amount: 40 }],
    ["corrige la fecha del último a ayer", { count: 1, categoryId: null, text: null, date: null, kind: null }, { date: "2026-12-24" }],
    ["no, eran 15", { count: 1, categoryId: null, text: null, date: null, kind: null }, { amount: 15 }],
    ["No, era de ropa", { count: 1, categoryId: null, text: null, date: null, kind: null }, { categoryId: id("Ropa") }],
    ["no, 12,30", { count: 1, categoryId: null, text: null, date: null, kind: null }, { amount: 12.3 }],
  ])("update: %s", (text, target, change) => expect(cmd(text)).toEqual({ kind: "update", target, change }));
});

describe("matchCategory", () => {
  it("prefers the longest keyword and accepts plurals", () => {
    expect(matchCategory("gasolina", cats)).toBe(id("Gasolina")); // not "gas"
    expect(matchCategory("cafes", cats)).toBe(id("Restaurantes"));
    expect(matchCategory("pantalones", cats)).toBe(id("Ropa")); // not "pan"
    expect(matchCategory("cortefiel", cats)).toBeNull();
  });
});

import { withLanguageKeywords } from "./categories";

describe("English", () => {
  const en = withLanguageKeywords(cats, "en");
  const add = (text: string) => {
    const cmd = interpret(text, en, TODAY, "en");
    if (cmd.kind !== "add") throw new Error(`${text} → ${JSON.stringify(cmd)}`);
    return cmd.items.map((x) => [x.amount, cats.find((c) => c.id === x.categoryId)?.name ?? null, x.concept, x.date]);
  };

  it.each([
    ["12.50 at the supermarket", [[12.5, "Supermercado", "Supermarket", TODAY]]],
    ["I spent 20 euros on gas.", [[20, "Gasolina", "Gas", TODAY]]],
    ["€30 for petrol", [[30, "Gasolina", "Petrol", TODAY]]],
    ["Netflix 13.99", [[13.99, "Suscripciones", "Netflix", TODAY]]],
    ["Two coffees, 3.40 euros", [[3.4, "Restaurantes", "Two coffees", TODAY]]],
    ["1,200 for rent", [[1200, "Hogar", "Rent", TODAY]]],
    ["60 on the electricity bill", [[60, "Facturas", "Electricity bill", TODAY]]],
    [
      "12.50 at the supermarket and 30 for gas",
      [
        [12.5, "Supermercado", "Supermarket", TODAY],
        [30, "Gasolina", "Gas", TODAY],
      ],
    ],
    [
      "10 for gas, 5 for coffee and 8 at the movies",
      [
        [10, "Gasolina", "Gas", TODAY],
        [5, "Restaurantes", "Coffee", TODAY],
        [8, "Ocio", "Movies", TODAY],
      ],
    ],
    ["twelve fifty at the bakery", [[12.5, "Supermercado", "Bakery", TODAY]]],
    ["twenty five euros at Zara", [[25, "Ropa", "Zara", TODAY]]],
    ["twenty bucks on dinner", [[20, "Restaurantes", "Dinner", TODAY]]],
    ["two hundred and fifty for the phone", [[250, "Facturas", "Phone", TODAY]]],
    ["twelve and a half on bread", [[12.5, "Supermercado", "Bread", TODAY]]],
    ["50 cents for parking", [[0.5, "Transporte", "Parking", TODAY]]],
    ["yesterday 25 at the restaurant", [[25, "Restaurantes", "Restaurant", "2026-12-24"]]],
    ["last Monday 60 for gas", [[60, "Gasolina", "Gas", "2026-12-21"]]],
    ["on the 3rd, 15 at the pharmacy", [[15, "Salud", "Pharmacy", "2026-12-03"]]],
    ["November 28 90 for electricity", [[90, "Facturas", "Electricity", "2026-11-28"]]],
    ["the day before yesterday 9 at the cinema", [[9, "Ocio", "Cinema", "2026-12-23"]]],
    ["15 euros at Cortefiel", [[15, null, "Cortefiel", TODAY]]],
  ])("%s", (text, expected) => expect(add(text)).toEqual(expected));

  const cmd = (text: string) => interpret(text, en, TODAY, "en");
  const LAST = { count: 1, categoryId: null, text: null, date: null, kind: null };

  it.each([
    ["delete the last one", LAST],
    ["Remove the last expense.", { ...LAST, kind: "expense" }],
    ["delete the last two", { ...LAST, count: 2 }],
    ["delete the gas one", { ...LAST, categoryId: id("Gasolina") }],
    ["remove the supermarket one from yesterday", { ...LAST, categoryId: id("Supermercado"), date: "2026-12-24" }],
  ])("delete: %s", (text, target) => expect(cmd(text)).toEqual({ kind: "delete", target }));

  it.each([
    ["change the last one to 15", LAST, { amount: 15 }],
    ["change the last one to restaurants", LAST, { categoryId: id("Restaurantes") }],
    ["change the gas one from yesterday to 40 euros", { ...LAST, categoryId: id("Gasolina"), date: "2026-12-24" }, { amount: 40 }],
    ["make it 18", LAST, { amount: 18 }],
    ["no, it was 15", LAST, { amount: 15 }],
    ["No, it was clothes", LAST, { categoryId: id("Ropa") }],
    ["no, 12.30", LAST, { amount: 12.3 }],
  ])("update: %s", (text, target, change) => expect(cmd(text)).toEqual({ kind: "update", target, change }));

  it("explains in English when there is no amount", () => {
    expect(cmd("at the supermarket")).toEqual({ kind: "none", reason: 'I couldn\'t find an amount in "at the supermarket".' });
  });
});

describe("income", () => {
  const en = withLanguageKeywords(cats, "en");

  it.each([
    ["Cobré 1.800 de nómina", [["income", 1800, "Nómina", "Nómina"]]],
    ["me han pagado 250 por unas clases", [["income", 250, "Extras", "Clases"]]],
    ["me han ingresado 40 de un bizum", [["income", 40, "Devoluciones", "Bizum"]]],
    ["vendí la bici en Wallapop por 120", [["income", 120, "Ventas", "Vendí la bici en Wallapop"]]],
    ["la nómina, 1.750 euros", [["income", 1750, "Nómina", "Nómina"]]],
    ["me regalaron 50 por mi cumpleaños", [["income", 50, "Regalos", "Mi cumpleaños"]]],
    ["he cobrado 300", [["income", 300, null, ""]]],
    // Income carries on until an expense word or a clear expense type comes back
    ["cobré 1.800 de nómina y 200 de extras", [["income", 1800, "Nómina", "Nómina"], ["income", 200, "Extras", "Extras"]]],
    ["cobré 1.800 de nómina y me gasté 50 en el súper", [["income", 1800, "Nómina", "Nómina"], ["expense", 50, "Supermercado", "Súper"]]],
    ["cobré 1.800 y 50 en el súper", [["income", 1800, null, ""], ["expense", 50, "Supermercado", "Súper"]]],
    // Not income
    ["30 en un regalo para mamá", [["expense", 30, null, "Regalo para mamá"]]],
    ["he pagado 20 de luz", [["expense", 20, "Facturas", "Luz"]]],
  ])("%s", (text, expected) => expect(records(text)).toEqual(expected));

  it.each([
    ["got paid 1,800", [["income", 1800, null, ""]]],
    ["I got my salary, 1,750 euros", [["income", 1750, "Nómina", "Salary"]]],
    ["earned 200 from a side job", [["income", 200, "Extras", "Side job"]]],
    ["received a 45 euro refund", [["income", 45, "Devoluciones", "Refund"]]],
    ["sold my old phone for 90", [["income", 90, "Ventas", "Sold my old phone"]]],
    ["got paid 1,800 and spent 40 on gas", [["income", 1800, null, ""], ["expense", 40, "Gasolina", "Gas"]]],
    ["I paid 20 for parking", [["expense", 20, "Transporte", "Parking"]]],
  ])("%s", (text, expected) => expect(records(text, en, "en")).toEqual(expected));

  it("targets income or expenses when you say which", () => {
    const LAST = { count: 1, categoryId: null, text: null, date: null };
    expect(interpret("borra el último ingreso", cats, TODAY)).toEqual({ kind: "delete", target: { ...LAST, kind: "income" } });
    expect(interpret("delete the last income", en, TODAY, "en")).toEqual({ kind: "delete", target: { ...LAST, kind: "income" } });
    expect(interpret("cambia la nómina a 1.900", cats, TODAY)).toEqual({
      kind: "update",
      target: { ...LAST, categoryId: id("Nómina"), kind: null },
      change: { amount: 1900 },
    });
  });
});
