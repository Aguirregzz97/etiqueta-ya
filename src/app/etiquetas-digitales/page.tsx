import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Configurator } from "@/components/configurator/configurator";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings } from "@/lib/settings/server";

export const metadata: Metadata = {
  title: "Etiquetas digitales personalizadas · EtiquetaYa",
  description:
    "Sube tu diseño, elige material, acabado, forma y tamaño, y ve tu etiqueta al instante.",
};

// Rendered per request: the only cache is the fetch in `getUsdMxnRate`, so a
// Banxico failure is retried on the next request instead of being pinned.
export const dynamic = "force-dynamic";

export default async function EtiquetasDigitalesPage({
  searchParams,
}: {
  searchParams: Promise<{
    editar?: string | string[];
    pedido?: string | string[];
    linea?: string | string[];
  }>;
}) {
  const { editar, pedido, linea } = await searchParams;
  // ?editar=<cart line> edits a cart line; ?pedido=<order>&linea=<n> orders
  // a past order's line again.
  const position =
    typeof linea === "string" && /^\d{1,3}$/.test(linea) ? Number(linea) : NaN;
  const editSource: EditSource | undefined =
    typeof editar === "string"
      ? { from: "cart", lineId: editar }
      : typeof pedido === "string" && Number.isInteger(position)
        ? { from: "order", orderId: pedido, position }
        : undefined;
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
  ]);
  // Internal costs are shown only by `pnpm dev` with ENV=local in .env.local.
  // Next also loads .env.local for `next start`, so require development mode too.
  const showCosts =
    process.env.ENV === "local" && process.env.NODE_ENV === "development";

  return (
    <main className="flex flex-1 flex-col">
      <Configurator
        key={
          editSource?.from === "cart"
            ? editSource.lineId
            : editSource
              ? `${editSource.orderId}:${editSource.position}`
              : "new"
        }
        fx={fx}
        digital={settings.digital}
        showCosts={showCosts}
        editSource={editSource}
        intro={
          <header className="space-y-2">
            <p className="rise-in text-brand-ink text-sm font-semibold tracking-wide uppercase">
              Impresas y cortadas en Monterrey
            </p>
            <h1
              className="rise-in text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
              style={{ "--i": 1 } as CSSProperties}
            >
              Etiquetas digitales personalizadas
            </h1>
            <p
              className="rise-in text-muted-foreground max-w-2xl text-pretty"
              style={{ "--i": 2 } as CSSProperties}
            >
              Sube tu diseño, elige material, forma y tamaño, y ve el precio al
              instante.
            </p>
          </header>
        }
      />
    </main>
  );
}
