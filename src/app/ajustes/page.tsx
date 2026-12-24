import { CategorySettings } from "@/components/CategorySettings";
import { listCategories } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tipos de gasto" };

export default async function Settings() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">Tipos de gasto</h1>
      <p className="mt-1 text-muted">
        Cada tipo reconoce sus palabras clave al hablar: «súper», «Mercadona»… Las que enseñas al contestar una pregunta aparecen aquí.
      </p>
      <CategorySettings categories={await listCategories()} />
    </div>
  );
}
