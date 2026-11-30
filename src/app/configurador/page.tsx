import type { Metadata } from "next";
import Link from "next/link";
import { Configurator } from "@/components/configurator/configurator";
import { ModeToggle } from "@/components/mode-toggle";
import { getUsdMxnRate } from "@/lib/fx/banxico";

export const metadata: Metadata = {
  title: "Configura tu etiqueta · EtiquetaYa",
  description:
    "Sube tu diseño, elige material, acabado, forma y tamaño, y ve tu etiqueta al instante.",
};

export const revalidate = 43200;

export default async function ConfiguradorPage() {
  const fx = await getUsdMxnRate();

  return (
    <>
      <header className="flex items-center justify-between border-b px-4 py-3 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          EtiquetaYa
        </Link>
        <ModeToggle />
      </header>
      <main className="flex flex-1 flex-col">
        <Configurator fx={fx} />
      </main>
    </>
  );
}
