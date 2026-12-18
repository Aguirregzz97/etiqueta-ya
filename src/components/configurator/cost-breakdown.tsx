"use client";

import { perimeterIn } from "@/lib/configurator/perimeter";
import { sheetCost, type Quote } from "@/lib/configurator/pricing";
import { CUT, FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import { DEFAULT_SETTINGS, type DigitalSettings } from "@/lib/settings/schema";
import type { LabelConfig } from "@/lib/configurator/types";
import type { ExchangeRate } from "@/lib/fx/banxico";
import {
  InternalBreakdown,
  num,
  pct,
  type BreakdownRow,
} from "@/components/pricing/internal-breakdown";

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
  if (!quote.fits) {
    return (
      <InternalBreakdown
        facts={[]}
        rows={[]}
        unitLabel=""
        orderLabel=""
        testId="cost-breakdown"
        className={className}
      >
        <p>La etiqueta no cabe en la planilla.</p>
      </InternalBreakdown>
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
  const order = (perSheetUsd: number) => perSheetUsd * sheets * rate;

  const facts: [string, string][] = [
    [
      "Acomodo",
      `${perSheet} por planilla (opción ${layout.option}: ${layout.cols}×${layout.rows}${layout.cols2 * layout.rows2 ? ` + ${layout.cols2}×${layout.rows2} girada` : ""}${layout.leftOutForMarks ? ` − ${layout.leftOutForMarks} junto a las marcas` : ""}) · ${pct(layout.usage)} aprovechado`,
    ],
    ["Perímetro por etiqueta", `${num(perimeter)} in`],
    [
      "Corte por planilla",
      `${num(c.cut.cutMeters)} m · ${num(c.cut.minutes)} min`,
    ],
    [
      "Planillas",
      `${sheets} (${quote.labelsDelivered.toLocaleString("es-MX")} etiquetas) · mínimo ${quote.minimumSheets}`,
    ],
    [
      "Tipo de cambio",
      `FIX ${num(fx.mxnPerUsd)} × ${1 + FX_BUFFER} = ${num(rate)} MXN/USD (${fx.source})`,
    ],
  ];

  const perSheetRows: { label: string; usd: number; total?: boolean }[] = [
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
  const rows: BreakdownRow[] = [
    ...perSheetRows.map((r) => ({ ...r, mxn: order(r.usd) })),
    {
      label: "Cargo por trabajo (sin utilidad ni comisión)",
      mxn: quote.fixedMxn,
    },
    { label: "Subtotal (redondeado)", mxn: quote.subtotal, total: true },
    { label: `IVA ${pct(IVA_RATE)}`, mxn: quote.iva },
    { label: "Total", mxn: quote.total, total: true },
  ];

  return (
    <InternalBreakdown
      facts={facts}
      rows={rows}
      unitLabel="USD/planilla"
      orderLabel="MXN pedido"
      testId="cost-breakdown"
      className={className}
    />
  );
}
