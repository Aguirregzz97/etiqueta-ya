"use client";

import {
  InternalBreakdown,
  num,
  pct,
  type BreakdownRow,
} from "@/components/pricing/internal-breakdown";
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { LASER_PRINT_TEXT } from "@/lib/cart/kinds/laser-label";
import type { LaserQuote } from "@/lib/laser/pricing";
import { saleUsd } from "@/lib/pricing/list-price";
import type { LaserSettings } from "@/lib/settings/schema";

/** Internal breakdown of a printed laser quote (ENV=local only). */
export function LaserCostBreakdown({
  quote,
  fx,
  laser,
  className,
}: {
  quote: LaserQuote;
  fx: ExchangeRate;
  laser: LaserSettings;
  className?: string;
}) {
  const { sheetUsd } = laser[quote.print];
  const sale = saleUsd(sheetUsd, laser);
  const rate = fx.mxnPerUsd * (1 + FX_BUFFER);
  const order = (perSheetUsd: number) => perSheetUsd * quote.sheets * rate;
  const facts: [string, string][] = [
    [
      "Formato",
      `${quote.perSheet} por hoja · ${LASER_PRINT_TEXT[quote.print]}`,
    ],
    [
      "Hojas",
      `${quote.sheets} (${quote.labelsDelivered.toLocaleString("es-MX")} etiquetas) · mínimo ${quote.minimumSheets}`,
    ],
    [
      "Tipo de cambio",
      `FIX ${num(fx.mxnPerUsd)} × ${1 + FX_BUFFER} = ${num(rate)} MXN/USD (${fx.source})`,
    ],
  ];
  const perSheet = [
    { label: "Costo por hoja", usd: sheetUsd },
    { label: `Utilidad ${pct(laser.utilidad)}`, usd: sale * laser.utilidad },
    { label: `Comisión ${pct(laser.comision)}`, usd: sale * laser.comision },
    { label: "Precio de venta", usd: sale, total: true },
  ];
  const rows: BreakdownRow[] = [
    ...perSheet.map((r) => ({ ...r, mxn: order(r.usd) })),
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
      unitLabel="USD/hoja"
      orderLabel="MXN pedido"
      testId="laser-cost-breakdown"
      className={className}
    />
  );
}
