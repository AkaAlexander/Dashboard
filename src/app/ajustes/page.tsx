import type { Metadata } from "next";
import { CategorySettings } from "@/components/CategorySettings";
import { listCategories } from "@/lib/db";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).types.title };
}

export default async function Settings() {
  const lang = await getLang();
  const t = dict(lang).types;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
      <p className="mt-1 text-muted">{t.intro}</p>
      {t.englishNote && <p className="mt-1 text-sm text-muted">{t.englishNote}</p>}
      <CategorySettings lang={lang} categories={await listCategories()} />
    </div>
  );
}
