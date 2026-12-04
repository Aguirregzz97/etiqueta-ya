"use client";

import { perimeterIn } from "@/lib/configurator/perimeter";
import { sheetCost, type Quote } from "@/lib/configurator/pricing";
import { CUT, FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import { DEFAULT_SETTINGS, type DigitalSettings } from "@/lib/settings/schema";
import type { LabelConfig } from "@/lib/configurator/types";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { cn } from "@/lib/utils";

const usd = (n: number) => `$${n.toFixed(6)}`;
const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
}).format;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (n: number, digits = 4) => Number(n.toFixed(digits)).toString();

interface CostBreakdownProps {
  config: LabelConfig;
  quote: Quote;
  fx: ExchangeRate;
  digital?: DigitalSettings;
  className?: string;
}

/**
 * Internal cost breakdown, rendered only when the server sets ENV=local.
 * Every row is one step of the workbook chain, per sheet in USD and for the
 * whole order in MXN at the quoted rate.
 */
export function CostBreakdown({
  config,
  quote,
  fx,
  digital = DEFAULT_SETTINGS.digital,
  className,
}: CostBreakdownProps) {
  const frame = cn(
    "space-y-3 rounded-xl border border-dashed border-amber-500/60 bg-amber-50/40 p-4 text-xs dark:bg-amber-950/20",
    className,
  );
  const title = (
    <p className="font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-400">
      Desglose de costos · solo local
    </p>
  );
  if (!quote.fits) {
    return (
      <section className={frame} data-testid="cost-breakdown">
        {title}
        <p>La etiqueta no cabe en la planilla.</p>
      </section>
    );
  }

  const { layout, sheets, perSheet } = quote;
  const perimeter = perimeterIn(config.shape, config.widthIn, config.heightIn);
  const c = sheetCost(
    config.material,
    config.laminate,
    perimeter,
    perSheet,
    digital,
  );
  const rate = fx.mxnPerUsd * (1 + FX_BUFFER);
  const order = (perSheetUsd: number) => mxn(perSheetUsd * sheets * rate);

  const facts: [string, string][] = [
    [
      "Acomodo",
      `${perSheet} por planilla (opción ${layout.option}: ${layout.cols}×${layout.rows}${layout.cols2 * layout.rows2 ? ` + ${layout.cols2}×${layout.rows2} girada` : ""}) · ${pct(layout.usage)} aprovechado`,
    ],
    ["Perímetro por etiqueta", `${num(perimeter)} in`],
    [
      "Corte por planilla",
      `${num(c.cut.cutMeters)} m · ${num(c.cut.minutes)} min`,
    ],
    [
      "Planillas",
      `${sheets} (${quote.labelsDelivered.toLocaleString("es-MX")} etiquetas)`,
    ],
    [
      "Tipo de cambio",
      `FIX ${num(fx.mxnPerUsd)} × ${1 + FX_BUFFER} = ${num(rate)} MXN/USD (${fx.source})`,
    ],
  ];

  const rows: { label: string; usd: number; total?: boolean }[] = [
    { label: "Material + laminado", usd: c.materialUsd },
    {
      label: `Corte: mano de obra (${num(CUT.laborUsdPerHour)} USD/h)`,
      usd: c.cut.laborUsd,
    },
    {
      label: `Corte: navaja (${CUT.bladeCostUsd} USD / ${CUT.bladeLifeMeters.toLocaleString("es-MX")} m)`,
      usd: c.cut.bladeUsd,
    },
    { label: `Corte: merma ${pct(CUT.waste)}`, usd: c.cut.wasteUsd },
    { label: "Costo", usd: c.costUsd, total: true },
    { label: `Utilidad CT ${pct(digital.utilidad)}`, usd: c.marginUsd },
    { label: `Comisión agente ${pct(digital.comision)}`, usd: c.commissionUsd },
    { label: "Precio de venta", usd: c.priceUsd, total: true },
  ];

  return (
    <section className={frame} data-testid="cost-breakdown">
      {title}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-medium">Concepto</th>
              <th className="py-1 text-right font-medium">USD/planilla</th>
              <th className="py-1 text-right font-medium">MXN pedido</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.label}
                className={cn(r.total && "border-t font-semibold")}
              >
                <td className="py-1 pr-2">{r.label}</td>
                <td className="py-1 text-right">{usd(r.usd)}</td>
                <td className="py-1 text-right">{order(r.usd)}</td>
              </tr>
            ))}
            <tr className="border-t">
              <td className="py-1 pr-2">Subtotal (redondeado)</td>
              <td />
              <td className="py-1 text-right">{mxn(quote.subtotal)}</td>
            </tr>
            <tr>
              <td className="py-1 pr-2">IVA {pct(IVA_RATE)}</td>
              <td />
              <td className="py-1 text-right">{mxn(quote.iva)}</td>
            </tr>
            <tr className="border-t font-semibold">
              <td className="py-1 pr-2">Total (redondeado por línea)</td>
              <td />
              <td className="py-1 text-right">{mxn(quote.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
