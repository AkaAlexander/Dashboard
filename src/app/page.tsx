import { Dashboard } from "@/components/Dashboard";
import { listCategories, listExpenses, listUncategorized } from "@/lib/db";
import { getLang } from "@/lib/lang-server";
import { isoDate } from "@/lib/text";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const today = isoDate(new Date());
  const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : today.slice(0, 7);
  const [categories, expenses, uncategorized, lang] = await Promise.all([listCategories(), listExpenses(month), listUncategorized(), getLang()]);
  return <Dashboard lang={lang} month={month} today={today} categories={categories} expenses={expenses} uncategorized={uncategorized} />;
}
