import type { Metadata } from "next";
import Link from "next/link";
import { Configurator } from "@/components/configurator/configurator";
import { ModeToggle } from "@/components/mode-toggle";
import { getUsdMxnRate } from "@/lib/fx/banxico";

export const metadata: Metadata = {
  title: "Etiquetas digitales personalizadas · EtiquetaYa",
  description:
    "Sube tu diseño, elige material, acabado, forma y tamaño, y ve tu etiqueta al instante.",
};

// Rendered per request: the only cache is the fetch in `getUsdMxnRate`, so a
// Banxico failure is retried on the next request instead of being pinned.
export const dynamic = "force-dynamic";

export default async function EtiquetasDigitalesPage() {
  const fx = await getUsdMxnRate();
  // Internal costs are shown only by `pnpm dev` with ENV=local in .env.local.
  // Next also loads .env.local for `next start`, so require development mode too.
  const showCosts =
    process.env.ENV === "local" && process.env.NODE_ENV === "development";

  return (
    <>
      <header className="flex items-center justify-between border-b px-4 py-3 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          EtiquetaYa
        </Link>
        <ModeToggle />
      </header>
      <main className="flex flex-1 flex-col">
        <h1 className="sr-only">Etiquetas digitales personalizadas</h1>
        <Configurator fx={fx} showCosts={showCosts} />
      </main>
    </>
  );
}
