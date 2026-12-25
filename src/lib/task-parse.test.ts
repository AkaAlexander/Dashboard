import { describe, expect, it } from "vitest";
import { interpretTask, parseNewTasks, type TaskLike } from "./task-parse";

const tasks: TaskLike[] = [
  { id: 1, title: "Comprar pan", done: false, createdAt: "2026-12-20T10:00:00Z" },
  { id: 2, title: "Llamar al médico", done: false, createdAt: "2026-12-21T10:00:00Z" },
  { id: 3, title: "Pagar el alquiler", done: true, createdAt: "2026-12-22T10:00:00Z" },
  { id: 4, title: "Write the quarterly report", done: false, createdAt: "2026-12-23T10:00:00Z" },
  { id: 5, title: "Call mum", done: false, createdAt: "2026-12-24T10:00:00Z" },
  { id: 6, title: "Reply to Martha's email", done: false, createdAt: "2026-12-19T10:00:00Z" },
];

const add = (text: string) => parseNewTasks(text).map((x) => [x.title, x.priority]);
const cmd = (text: string) => interpretTask(text, tasks);

describe("new tasks", () => {
  it.each([
    ["Comprar pan", [["Comprar pan", "normal"]]],
    ["Añade comprar pan.", [["Comprar pan", "normal"]]],
    ["Añade, comprar pan y leche", [["Comprar pan y leche", "normal"]]],
    ["comprar pan y llamar al médico", [["Comprar pan", "normal"], ["Llamar al médico", "normal"]]],
    ["Tengo que llamar al médico, pagar el alquiler y sacar la basura.", [["Llamar al médico", "normal"], ["Pagar el alquiler", "normal"], ["Sacar la basura", "normal"]]],
    ["Comprar pan. Llamar a Lucía.", [["Comprar pan", "normal"], ["Llamar a Lucía", "normal"]]],
    ["Urgente: pagar el alquiler", [["Pagar el alquiler", "high"]]],
    ["Pagar el alquiler, es urgente", [["Pagar el alquiler", "high"]]],
    ["llamar al banco que es importante y ordenar el armario sin prisa", [["Llamar al banco", "high"], ["Ordenar el armario", "low"]]],
    ["Revisar el coche con prioridad baja", [["Revisar el coche", "low"]]],
    ["Recuérdame que tengo que llamarle a Juan", [["Llamarle a Juan", "normal"]]],
    ["apunta comprar azúcar y café a la lista", [["Comprar azúcar y café", "normal"]]],
    ["Comprar 1,5 kg de patatas", [["Comprar 1,5 kg de patatas", "normal"]]],
    ["Hay que regar las plantas y también limpiar el baño", [["Regar las plantas", "normal"], ["Limpiar el baño", "normal"]]],
  ])("es: %s", (text, expected) => {
    expect(add(text)).toEqual(expected);
  });

  it.each([
    ["Buy milk", [["Buy milk", "normal"]]],
    ["Add buy milk and bread to my list", [["Buy milk and bread", "normal"]]],
    ["buy milk and call mum", [["Buy milk", "normal"], ["Call mum", "normal"]]],
    ["Remind me to pay the rent, it's urgent", [["Pay the rent", "high"]]],
    ["I need to book the dentist, renew my passport and clean the garage, no rush", [["Book the dentist", "normal"], ["Renew my passport", "normal"], ["Clean the garage", "low"]]],
    ["Important: send the invoice", [["Send the invoice", "high"]]],
    ["Fix the bike low priority", [["Fix the bike", "low"]]],
  ])("en: %s", (text, expected) => {
    expect(add(text)).toEqual(expected);
  });
});

describe("commands", () => {
  it.each([
    // Done
    ["Marca comprar pan como hecha", { kind: "done", ids: [1] }],
    ["He terminado lo de llamar al médico", { kind: "done", ids: [2] }],
    ["Ya he hecho la de comprar pan", { kind: "done", ids: [1] }],
    ["Tacha comprar pan", { kind: "done", ids: [1] }],
    ["comprar pan ya está hecho", { kind: "done", ids: [1] }],
    ["Marca comprar pan y llamar al médico como hechas", { kind: "done", ids: [1, 2] }],
    ["márcala como hecha", { kind: "done", ids: [5] }],
    ["Mark the quarterly report as done", { kind: "done", ids: [4] }],
    ["mark reply to Martha's email as done", { kind: "done", ids: [6] }],
    ["Marca responder a Marta como hecha", { kind: "none", reason: "notFound" }],
    ["I finished the report", { kind: "done", ids: [4] }],
    ["Check off call mum", { kind: "done", ids: [5] }],
    ["call mum is done", { kind: "done", ids: [5] }],
    ["finish the quarterly report", { kind: "done", ids: [4] }],
    // Undone
    ["Desmarca pagar el alquiler", { kind: "undone", ids: [3] }],
    ["Marca el alquiler como pendiente", { kind: "undone", ids: [3] }],
    ["Reopen pay the rent", { kind: "none", reason: "notFound" }],
    // Delete
    ["Borra comprar pan", { kind: "delete", ids: [1] }],
    ["Borra la última", { kind: "delete", ids: [5] }],
    ["Elimina la tarea de llamar al médico", { kind: "delete", ids: [2] }],
    ["Delete the last one", { kind: "delete", ids: [5] }],
    ["Remove call mum from my list", { kind: "delete", ids: [5] }],
    ["Borra las hechas", { kind: "delete", ids: [3] }],
    ["Clear completed tasks", { kind: "delete", ids: [3] }],
    ["Borra hacer la declaración", { kind: "none", reason: "notFound" }],
    // Priority
    ["Marca llamar al médico como urgente", { kind: "priority", ids: [2], priority: "high" }],
    ["Cambia la prioridad de comprar pan a baja", { kind: "priority", ids: [1], priority: "low" }],
    ["Sube la prioridad de comprar pan", { kind: "priority", ids: [1], priority: "high" }],
    ["Mark call mum as low priority", { kind: "priority", ids: [5], priority: "low" }],
    // Focus
    ["Empieza un pomodoro con comprar pan", { kind: "focus", id: 1, timer: "pomodoro" }],
    ["Modo foco", { kind: "focus", id: null, timer: null }],
    ["Foco en llamar al médico", { kind: "focus", id: 2, timer: null }],
    ["Start a pomodoro on call mum", { kind: "focus", id: 5, timer: "pomodoro" }],
    ["focus mode", { kind: "focus", id: null, timer: null }],
    ["Pomodoro", { kind: "focus", id: null, timer: "pomodoro" }],
    // Stopwatch
    ["Empieza el cronómetro con comprar pan", { kind: "focus", id: 1, timer: "stopwatch" }],
    ["Cronómetro", { kind: "focus", id: null, timer: "stopwatch" }],
    ["Cronométrame en llamar al médico", { kind: "focus", id: 2, timer: "stopwatch" }],
    ["Start the stopwatch on the quarterly report", { kind: "focus", id: 4, timer: "stopwatch" }],
    ["time me on call mum", { kind: "focus", id: 5, timer: "stopwatch" }],
  ])("%s", (text, expected) => {
    expect(cmd(text)).toEqual(expected);
  });

  it("imperatives and look-alikes stay new tasks when nothing matches", () => {
    expect(cmd("Quita la mancha del sofá")).toEqual({ kind: "add", items: [{ title: "Quita la mancha del sofá", priority: "normal" }] });
    expect(cmd("Finish the tax form")).toEqual({ kind: "add", items: [{ title: "Finish the tax form", priority: "normal" }] });
    expect(cmd("Remove the stain")).toEqual({ kind: "add", items: [{ title: "Remove the stain", priority: "normal" }] });
    expect(cmd("Poner la lavadora")).toEqual({ kind: "add", items: [{ title: "Poner la lavadora", priority: "normal" }] });
  });

  it("empty", () => {
    expect(cmd("  . ")).toEqual({ kind: "none", reason: "empty" });
  });
});
