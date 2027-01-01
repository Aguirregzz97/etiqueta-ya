import type { Metadata } from "next";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { LaserDesigner } from "@/components/laser/laser-designer";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { findLaserFormat } from "@/lib/laser/formats";
import type { LaserPrint } from "@/lib/laser/pricing";
import { showInternalCosts } from "@/lib/internal-costs";
import { labelKind } from "@/lib/label-kinds";
import { getPublicSettings } from "@/lib/settings/server";

export const metadata: Metadata = {
  title: labelKind("laser").name,
  description: labelKind("laser").promise,
};

export const dynamic = "force-dynamic";

export default async function EtiquetasEnHojaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (k: string) =>
    typeof params[k] === "string" ? (params[k] as string) : undefined;
  const editar = one("editar");
  const pedido = one("pedido");
  const linea = one("linea");
  const source: EditSource | undefined = editar
    ? { from: "cart", lineId: editar }
    : pedido && linea && /^\d{1,3}$/.test(linea)
      ? { from: "order", orderId: pedido, position: Number(linea) }
      : undefined;
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getPublicSettings(),
  ]);
  const format = findLaserFormat(one("formato") ?? "");
  // ?impresion= (from a use page): "color" or "bn".
  const impresion = one("impresion");
  const print: LaserPrint | undefined =
    impresion === "color" ? "color" : impresion === "bn" ? "bw" : undefined;
  return (
    <main className="flex flex-1 flex-col">
      <LaserDesigner
        // A use page's link applies its format and print in place
        // (LaserDesigner), keeping the customer's design.
        key={source ? JSON.stringify(source) : "new"}
        mxnPerUsd={fx.mxnPerUsd}
        laser={settings.laser}
        costsFx={showInternalCosts() ? fx : null}
        initialFormatId={format?.id}
        initialPrint={print}
        source={source}
      />
    </main>
  );
}
