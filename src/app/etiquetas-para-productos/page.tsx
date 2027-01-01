import type { Metadata } from "next";
import { LabelKindIntro } from "@/components/site/label-kind-intro";
import { Configurator } from "@/components/configurator/configurator";
import type { EditSource } from "@/components/configurator/use-edit-line";
import { digitalPresetFrom } from "@/lib/configurator/preset";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { showInternalCosts } from "@/lib/internal-costs";
import { labelKind } from "@/lib/label-kinds";
import { getPublicSettings } from "@/lib/settings/server";

export const metadata: Metadata = {
  title: labelKind("digital").name,
  description: labelKind("digital").promise,
};

// Rendered per request: only the data is cached (the fetch in `getUsdMxnRate`
// and `getPublicSettings`), so a Banxico failure is retried on the next
// request instead of being pinned.
export const dynamic = "force-dynamic";

export default async function EtiquetasParaProductosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { editar, pedido, linea } = params;
  // ?material=&acabado=&forma= (from a use page) picks the starting options.
  const preset = digitalPresetFrom(params);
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
    getPublicSettings(),
  ]);
  const showCosts = showInternalCosts();

  return (
    <main className="flex flex-1 flex-col">
      <Configurator
        key={
          editSource?.from === "cart"
            ? editSource.lineId
            : editSource
              ? `${editSource.orderId}:${editSource.position}`
              : // A use page's link applies its options in place
                // (useConfigurator), keeping the customer's design.
                "new"
        }
        fx={fx}
        digital={settings.digital}
        showCosts={showCosts}
        editSource={editSource}
        preset={preset}
        intro={
          <LabelKindIntro kind="digital" compact={editSource !== undefined} />
        }
      />
    </main>
  );
}
