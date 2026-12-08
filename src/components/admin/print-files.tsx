import { DownloadIcon, PrinterIcon, ScissorsIcon } from "lucide-react";
import { digitalLabelKind } from "@/lib/cart/kinds/digital-label";
import { marksClear, printLayout } from "@/lib/print/line-layout";
import { placeable } from "@/lib/print/placeable";
import { LASER_PRINT_TEXT, laserLabelKind } from "@/lib/cart/kinds/laser-label";
import { findLaserFormat, type LaserFormatId } from "@/lib/laser/formats";
import { digitalForLine, laserForLine } from "@/lib/print/print-spec";
import type { DigitalSettings, LaserSettings } from "@/lib/settings/schema";

/**
 * "Archivos de impresión" for a custom label line: for digital labels the
 * planilla PDF and the cut file, for laser labels the sheet PDF, and how
 * many sheets to print. Nothing for other lines.
 */
export function PrintFiles({
  orderId,
  position,
  kind,
  config,
  printSpec,
  quantity,
  digital: current,
  laser,
}: {
  orderId: string;
  position: number;
  kind: string;
  /**
   * The line's quantity: 1 for custom labels, but lines saved before that
   * cap kept theirs and were paid for that many times over.
   */
  quantity: number;
  /** The line's frozen config (undefined when it couldn't be loaded). */
  config: unknown;
  /** The sheet settings it was priced with (older lines: none). */
  printSpec: unknown;
  digital: DigitalSettings;
  laser: LaserSettings;
}) {
  if (kind === "laser-label") {
    return (
      <LaserPrintFiles
        orderId={orderId}
        position={position}
        config={config}
        printSpec={printSpec}
        quantity={quantity}
        laser={laser}
      />
    );
  }
  if (kind !== "digital-label") return null;
  const parsed = digitalLabelKind.schema.safeParse(config);
  if (!parsed.success) return null;
  const { digital, frozen } = digitalForLine(current, printSpec);
  const layout = printLayout(parsed.data, digital);
  const bleedIn = parsed.data.marginIn > 0 ? 0 : digital.bleedMm / 25.4;
  const format = parsed.data.design.format;
  const base = `/api/admin/pedidos/${orderId}/lineas/${position}`;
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
            Imprime{" "}
            {sheetsText(layout.sheets, quantity, "planilla", "planillas")} ·{" "}
            {layout.perSheet} por planilla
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

const link =
  "text-brand-ink inline-flex items-center gap-1 text-sm font-medium hover:underline";

/** A laser line: the sheet PDF, how many sheets, B/N or color, at 100 %. */
/** "20 hojas (2 × 10)" when the line was paid more than once. */
function sheetsText(
  sheets: number,
  quantity: number,
  one: string,
  many: string,
): string {
  const total = sheets * quantity;
  const word = total === 1 ? one : many;
  return quantity > 1
    ? `${total} ${word} (${quantity} × ${sheets})`
    : `${total} ${word}`;
}

function LaserPrintFiles({
  orderId,
  position,
  config,
  printSpec,
  quantity,
  laser: current,
}: {
  orderId: string;
  position: number;
  config: unknown;
  printSpec: unknown;
  quantity: number;
  laser: LaserSettings;
}) {
  const parsed = laserLabelKind.schema.safeParse(config);
  if (!parsed.success) return null;
  const { formatId, print, labels } = parsed.data;
  const format = findLaserFormat(formatId);
  const box = (children: React.ReactNode) => (
    <div
      className="bg-muted/40 mt-2 space-y-1.5 rounded-lg border px-3 py-2 text-sm"
      data-testid={`print-files-${position}`}
    >
      <p className="flex items-center gap-1.5 font-medium">
        <PrinterIcon className="size-4" aria-hidden />
        Archivos de impresión
      </p>
      {children}
    </div>
  );
  if (!format) {
    return box(
      <p className="text-destructive">
        Este formato ya no existe; prepara la hoja a mano.
      </p>,
    );
  }
  const { laser, frozen } = laserForLine(
    current,
    formatId as LaserFormatId,
    printSpec,
  );
  const sheets = Math.max(laser.minSheets, Math.ceil(labels / format.perSheet));
  const designFormat = parsed.data.design.format;
  return box(
    <>
      <a
        href={`/api/admin/pedidos/${orderId}/lineas/${position}/hoja.pdf`}
        className={link}
      >
        <DownloadIcon className="size-4" aria-hidden />
        Hoja (PDF)
      </a>
      <p className="text-muted-foreground">
        Imprime {sheetsText(sheets, quantity, "hoja", "hojas")} de{" "}
        {format.perSheet} por hoja ·{" "}
        <strong className="text-foreground font-medium">
          {LASER_PRINT_TEXT[print]}
        </strong>
      </p>
      <p className="text-muted-foreground text-xs">
        Imprime al 100 % (tamaño real), sin ajustar a la página.
      </p>
      {!placeable(designFormat) ? (
        <p className="text-amber-700 dark:text-amber-400">
          Este diseño ({designFormat.toUpperCase()}) no se coloca solo: la hoja
          trae el lugar de cada etiqueta para colocarlo a mano.
        </p>
      ) : null}
      {!frozen ? (
        <p className="text-muted-foreground text-xs">
          Pedido anterior a guardar la hoja: usa los ajustes actuales.
        </p>
      ) : null}
    </>,
  );
}
