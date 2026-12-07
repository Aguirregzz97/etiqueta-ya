import { DownloadIcon, PrinterIcon, ScissorsIcon } from "lucide-react";
import { digitalLabelKind } from "@/lib/cart/kinds/digital-label";
import { marksClear, printLayout } from "@/lib/print/line-layout";
import { placeable } from "@/lib/print/placeable";
import { digitalForLine } from "@/lib/print/print-spec";
import type { DigitalSettings } from "@/lib/settings/schema";

/**
 * "Archivos de impresión" for a digital-label line: the planilla PDF and
 * the cut file, and how many planillas to print. Nothing for other lines.
 */
export function PrintFiles({
  orderId,
  position,
  kind,
  config,
  printSpec,
  digital: current,
}: {
  orderId: string;
  position: number;
  kind: string;
  /** The line's frozen config (undefined when it couldn't be loaded). */
  config: unknown;
  /** The planilla settings it was priced with (older lines: none). */
  printSpec: unknown;
  digital: DigitalSettings;
}) {
  if (kind !== "digital-label") return null;
  const parsed = digitalLabelKind.schema.safeParse(config);
  if (!parsed.success) return null;
  const { digital, frozen } = digitalForLine(current, printSpec);
  const layout = printLayout(parsed.data, digital);
  const bleedIn = parsed.data.marginIn > 0 ? 0 : digital.bleedMm / 25.4;
  const format = parsed.data.design.format;
  const base = `/api/admin/pedidos/${orderId}/lineas/${position}`;
  const link =
    "text-brand-ink inline-flex items-center gap-1 text-sm font-medium hover:underline";
  return (
    <div
      className="bg-muted/40 mt-2 space-y-1.5 rounded-lg border px-3 py-2 text-sm"
      data-testid={`print-files-${position}`}
    >
      <p className="flex items-center gap-1.5 font-medium">
        <PrinterIcon className="size-4" aria-hidden />
        Archivos de impresión
      </p>
      {layout.perSheet === 0 ? (
        <p className="text-destructive">
          Esta medida ya no cabe en la planilla con los ajustes actuales.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <a href={`${base}/planilla.pdf`} className={link}>
              <DownloadIcon className="size-4" aria-hidden />
              Planilla (PDF)
            </a>
            <a href={`${base}/corte.plt`} className={link}>
              <ScissorsIcon className="size-4" aria-hidden />
              Corte (PLT)
            </a>
          </div>
          <p className="text-muted-foreground">
            Imprime {layout.sheets}{" "}
            {layout.sheets === 1 ? "planilla" : "planillas"} · {layout.perSheet}{" "}
            por planilla
          </p>
          {!placeable(format) ? (
            <p className="text-amber-700 dark:text-amber-400">
              Este diseño ({format.toUpperCase()}) no se coloca solo: la
              planilla trae las marcas y el lugar de cada etiqueta para
              colocarlo a mano.
            </p>
          ) : null}
          {!frozen ? (
            <p className="text-muted-foreground text-xs">
              Pedido anterior a guardar la planilla: usa los ajustes actuales.
            </p>
          ) : null}
          {!marksClear(layout, bleedIn) ? (
            <p className="text-destructive">
              Los márgenes de la planilla tocan las marcas de registro: revisa
              Ajustes → Etiqueta digital.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
