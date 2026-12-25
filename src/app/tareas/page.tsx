import type { Metadata } from "next";
import { Tasks } from "@/components/Tasks";
import { listTasks } from "@/lib/db";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).tasks.title };
}

export default async function TasksPage() {
  const [tasks, lang] = await Promise.all([listTasks(), getLang()]);
  return <Tasks lang={lang} tasks={tasks} />;
}
