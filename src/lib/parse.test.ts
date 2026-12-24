import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES } from "./categories";
import { interpret, matchCategory, toNumber, type Command } from "./parse";

const cats = DEFAULT_CATEGORIES.map((c, i) => ({ id: i + 1, ...c }));
const id = (name: string) => cats.find((c) => c.name === name)!.id;
const TODAY = "2026-12-25"; // Friday

function adds(text: string) {
  const cmd = interpret(text, cats, TODAY);
  if (cmd.kind !== "add") throw new Error(`${text} → ${JSON.stringify(cmd)}`);
  return cmd.items.map((x) => [x.amount, cats.find((c) => c.id === x.categoryId)?.name ?? null, x.concept, x.date]);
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
    ["borra el último", { count: 1, categoryId: null, text: null, date: null }],
    ["Borra el último gasto.", { count: 1, categoryId: null, text: null, date: null }],
    ["elimina los dos últimos", { count: 2, categoryId: null, text: null, date: null }],
    ["borra el de gasolina", { count: 1, categoryId: id("Gasolina"), text: null, date: null }],
    ["quita el del súper de ayer", { count: 1, categoryId: id("Supermercado"), text: null, date: "2026-12-24" }],
    ["borra el de Cortefiel", { count: 1, categoryId: null, text: "cortefiel", date: null }],
  ])("delete: %s", (text, target) => expect(cmd(text)).toEqual({ kind: "delete", target }));

  it.each([
    ["cambia el último a 15", { count: 1, categoryId: null, text: null, date: null }, { amount: 15 }],
    ["cambia el último a restaurantes", { count: 1, categoryId: null, text: null, date: null }, { categoryId: id("Restaurantes") }],
    ["cambia el de gasolina de ayer a 40 euros", { count: 1, categoryId: id("Gasolina"), text: null, date: "2026-12-24" }, { amount: 40 }],
    ["corrige la fecha del último a ayer", { count: 1, categoryId: null, text: null, date: null }, { date: "2026-12-24" }],
    ["no, eran 15", { count: 1, categoryId: null, text: null, date: null }, { amount: 15 }],
    ["No, era de ropa", { count: 1, categoryId: null, text: null, date: null }, { categoryId: id("Ropa") }],
    ["no, 12,30", { count: 1, categoryId: null, text: null, date: null }, { amount: 12.3 }],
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
