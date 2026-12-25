import "server-only";
import { createExpenses, deleteExpenses, findTargets, getExpense, learnKeyword, listCategories, updateExpense, type Expense } from "./db";
import { withLanguageKeywords } from "./categories";
import { dict, type Lang } from "./i18n";
import { interpret, matchCategory } from "./parse";

/** What happened, with what the client needs to undo it. */
export type SayResult =
  | { kind: "added"; expenses: Expense[] }
  | { kind: "deleted"; expenses: Expense[] }
  | { kind: "updated"; before: Expense; after: Expense }
  | { kind: "answered"; before: Expense; after: Expense; learned: string | null }
  | { kind: "none"; reason: string };

/** `asking`: the record whose category the app is asking for; saying just "ropa" answers it. */
export async function say(text: string, today: string, lang: Lang, asking?: number): Promise<SayResult> {
  const cats = withLanguageKeywords(await listCategories(), lang);
  const cmd = interpret(text, cats, today, lang);
  const notFound = { kind: "none", reason: dict(lang).errors.noTarget } as const;
  switch (cmd.kind) {
    case "none": {
      const before = asking ? await getExpense(asking) : null;
      if (!before || before.categoryId !== null) return cmd;
      const categoryId = matchCategory(text, cats.filter((c) => c.kind === before.kind));
      if (!categoryId) return cmd;
      const after = await updateExpense(before.id, { categoryId });
      const learned = before.concept ? await learnKeyword(categoryId, before.concept) : null;
      return after ? { kind: "answered", before, after, learned } : cmd;
    }
    case "add": {
      const expenses = await createExpenses(
        cmd.items.map((x) => ({
          kind: x.kind,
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
      if (!targets.length) return notFound;
      return { kind: "deleted", expenses: await deleteExpenses(targets.map((e) => e.id)) };
    }
    case "update": {
      const [before] = await findTargets({ ...cmd.target, count: 1 });
      if (!before) return notFound;
      const after = await updateExpense(before.id, {
        ...(cmd.change.amount !== undefined && { amountCents: Math.round(cmd.change.amount * 100) }),
        ...(cmd.change.categoryId !== undefined && { categoryId: cmd.change.categoryId }),
        ...(cmd.change.date !== undefined && { date: cmd.change.date }),
      });
      return after ? { kind: "updated", before, after } : notFound;
    }
  }
}
