import { DownloadIcon } from "lucide-react";
import { CartLineImage } from "@/components/cart/cart-line-image";
import { PrintFiles, hasPrintWork } from "@/components/admin/print-files";
import { labelKind, labelKindOfItem } from "@/lib/label-kinds";
import { formatCentavos } from "@/lib/orders/email";
import { lineImage } from "@/lib/orders/line-image";
import type { OrderLineRecord } from "@/lib/orders/types";
import type { SavedVersion } from "@/lib/print/adjustments";
import type { Settings } from "@/lib/settings/schema";

export interface LineExtras {
  config: unknown;
  printSpec: unknown;
  versions: SavedVersion[] | undefined;
}

/**
 * Section 1's content: custom label lines first, each with its print block,
 * then the Tienda products under "Del inventario" (nothing to print).
 */
export function OrderLines({
  orderId,
  lines,
  extras,
  settings,
}: {
  orderId: string;
  lines: OrderLineRecord[];
  extras: (line: OrderLineRecord) => LineExtras;
  settings: Settings;
}) {
  const custom = lines.filter((l) => hasPrintWork(l.kind));
  const stock = lines.filter((l) => !hasPrintWork(l.kind));
  return (
    <div className="space-y-5">
      {custom.length > 0 ? (
        <ul className="divide-y">
          {custom.map((line) => {
            const x = extras(line);
            return (
              <li key={line.position} className="py-5 first:pt-0 last:pb-0">
                <LineRow line={line} config={x.config} settings={settings} />
                <PrintFiles
                  orderId={orderId}
                  position={line.position}
                  kind={line.kind}
                  config={x.config}
                  printSpec={x.printSpec}
                  digital={settings.digital}
                  laser={settings.laser}
                  quantity={line.quantity}
                  designFileId={line.designFileId}
                  sheetVersions={x.versions}
                />
              </li>
            );
          })}
        </ul>
      ) : null}
      {stock.length > 0 ? (
        <div className={custom.length > 0 ? "border-t pt-4" : undefined}>
          {custom.length > 0 ? (
            <h3 className="text-muted-foreground mb-3 text-sm font-medium">
              Del inventario
            </h3>
          ) : null}
          <ul className="space-y-3">
            {stock.map((line) => (
              <li key={line.position}>
                <LineRow
                  line={line}
                  config={extras(line).config}
                  settings={settings}
                  compact
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function LineRow({
  line,
  config,
  settings,
  compact = false,
}: {
  line: OrderLineRecord;
  config: unknown;
  settings: Settings;
  compact?: boolean;
}) {
  // Staff may open the designs of paid orders.
  const image = line.designFileId ? null : lineImage(line.kind, config, true);
  const box = compact ? "size-14" : "size-20";
  return (
    <div className="flex gap-4">
      {line.designFileId ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked route
        <img
          src={`/api/design-files/${line.designFileId}/thumbnail`}
          alt=""
          loading="lazy"
          className={`bg-muted ${box} shrink-0 rounded-xl border object-contain`}
        />
      ) : image ? (
        <CartLineImage
          image={image}
          laserLayouts={settings.laser.formats}
          className={compact ? "size-14 rounded-xl" : "rounded-xl"}
        />
      ) : (
        <div
          aria-hidden
          className={`bg-muted ${box} shrink-0 rounded-xl border`}
        />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-medium">
            {line.title}
            {staffHintOf(line.kind)}
          </p>
          <p className="font-medium tabular-nums">
            {formatCentavos(line.unitCentavos * line.quantity)}
          </p>
        </div>
        <p className="text-muted-foreground text-sm">
          {line.details.join(" · ")}
        </p>
        <p className="text-muted-foreground text-sm">
          {line.quantity} × {formatCentavos(line.unitCentavos)}
        </p>
        {line.designFileId && !hasPrintWork(line.kind) ? (
          <a
            href={`/api/design-files/${line.designFileId}`}
            className="text-brand-ink inline-flex items-center gap-1 pt-1 text-sm font-medium hover:underline"
          >
            <DownloadIcon className="size-4" aria-hidden />
            Descargar diseño
          </a>
        ) : null}
      </div>
    </div>
  );
}

/** " (digital)" / " (láser)" after a custom label's title, for staff. */
function staffHintOf(itemKind: string) {
  const kind = labelKindOfItem(itemKind);
  return kind ? (
    <span className="text-muted-foreground font-normal">
      {" "}
      ({labelKind(kind).staffHint})
    </span>
  ) : null;
}
