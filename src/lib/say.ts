import "server-only";
import { createExpenses, deleteExpenses, findTargets, getExpense, learnKeyword, listCategories, updateExpense, type Expense } from "./db";
import { interpret, matchCategory } from "./parse";

/** What happened, with what the client needs to undo it. */
export type SayResult =
  | { kind: "added"; expenses: Expense[] }
  | { kind: "deleted"; expenses: Expense[] }
  | { kind: "updated"; before: Expense; after: Expense }
  | { kind: "answered"; before: Expense; after: Expense; learned: string | null }
  | { kind: "none"; reason: string };

/** `asking`: the expense whose category the app is asking for; saying just "ropa" answers it. */
export async function say(text: string, today: string, asking?: number): Promise<SayResult> {
  const cats = await listCategories();
  const cmd = interpret(text, cats, today);
  switch (cmd.kind) {
    case "none": {
      const categoryId = asking ? matchCategory(text, cats) : null;
      const before = asking && categoryId ? await getExpense(asking) : null;
      if (!before || before.categoryId !== null || !categoryId) return cmd;
      const after = await updateExpense(before.id, { categoryId });
      const learned = before.concept ? await learnKeyword(categoryId, before.concept) : null;
      return after ? { kind: "answered", before, after, learned } : cmd;
    }
    case "add": {
      const expenses = await createExpenses(
        cmd.items.map((x) => ({
          amountCents: Math.round(x.amount * 100),
          categoryId: x.categoryId,
          concept: x.concept,
          said: text.trim(),
          date: x.date,
        })),
      );
      return { kind: "added", expenses };
    }
    case "delete": {
      const targets = await findTargets(cmd.target);
      if (!targets.length) return { kind: "none", reason: "No encuentro ese gasto." };
      return { kind: "deleted", expenses: await deleteExpenses(targets.map((e) => e.id)) };
    }
    case "update": {
      const [before] = await findTargets({ ...cmd.target, count: 1 });
      if (!before) return { kind: "none", reason: "No encuentro ese gasto." };
      const after = await updateExpense(before.id, {
        ...(cmd.change.amount !== undefined && { amountCents: Math.round(cmd.change.amount * 100) }),
        ...(cmd.change.categoryId !== undefined && { categoryId: cmd.change.categoryId }),
        ...(cmd.change.date !== undefined && { date: cmd.change.date }),
      });
      return after ? { kind: "updated", before, after } : { kind: "none", reason: "No encuentro ese gasto." };
    }
  }
}
