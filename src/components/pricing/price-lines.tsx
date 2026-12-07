import { IVA_RATE } from "@/lib/configurator/pricing-config";
import type { PriceParts } from "@/lib/pricing/parts";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/**
 * What a total is made of, so the customer can add it up: the products,
 * the per-job charge (when there is one) and IVA. The total sits next to it.
 */
export function PriceLines({
  parts,
  itemsLabel,
  className,
}: {
  parts: PriceParts;
  /** First row, e.g. "Etiquetas · 10 hojas" or "Productos". */
  itemsLabel: string;
  className?: string;
}) {
  const rows: [string, number][] = [
    [itemsLabel, parts.items],
    ...(parts.fixed > 0
      ? [["Cargo por trabajo", parts.fixed] as [string, number]]
      : []),
    ...(parts.shipping > 0
      ? [["Envío", parts.shipping] as [string, number]]
      : []),
    [`IVA (${Math.round(IVA_RATE * 100)} %)`, parts.iva],
  ];
  return (
    <dl
      className={cn("space-y-1 text-sm", className)}
      data-testid="price-lines"
    >
      {rows.map(([label, amount]) => (
        <div key={label} className="flex items-baseline justify-between gap-4">
          <dt className="text-muted-foreground min-w-0">{label}</dt>
          <dd className="tabular-nums">{mxn.format(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
