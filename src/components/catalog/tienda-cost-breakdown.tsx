"use client";

import {
  InternalBreakdown,
  num,
  pct,
  type BreakdownRow,
} from "@/components/pricing/internal-breakdown";
import {
  sellingUnitOf,
  variantCost,
  variantPriceMxn,
  type Variant,
} from "@/lib/catalog/products";
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { saleUsd } from "@/lib/pricing/list-price";
import type { TiendaSettings } from "@/lib/settings/schema";

/**
 * Internal breakdown of a Tienda price (ENV=local only): blank laser sheets
 * per sheet and per pack; other USD-priced variants per unit.
 */
export function TiendaCostBreakdown({
  variant,
  fx,
  tienda,
  className,
}: {
  variant: Variant;
  fx: ExchangeRate;
  tienda: TiendaSettings;
  className?: string;
}) {
  const price = variantPriceMxn(variant, fx.mxnPerUsd, tienda);
  const cost = variantCost(variant, tienda);
  if (price === null || !cost) {
    return (
      <InternalBreakdown
        facts={[]}
        rows={[]}
        unitLabel=""
        orderLabel=""
        testId="tienda-cost-breakdown"
        className={className}
      >
        <p>
          {price === null
            ? "Sin precio todavía."
            : "Precio fijo en MXN (sin cálculo)."}
        </p>
      </InternalBreakdown>
    );
  }
  const { unitUsd, units: sheets, rates } = cost;
  const sale = saleUsd(unitUsd, rates);
  const rate = fx.mxnPerUsd * (1 + FX_BUFFER);
  const pack = (perUnitUsd: number) => perUnitUsd * sheets * rate;
  // listPriceMxn rounds once, after IVA: show that subtotal and let IVA be
  // the rest, so the rows add up to the price exactly.
  const subtotal = Math.round(pack(sale) * 100) / 100;
  const facts: [string, string][] = [
    ["Unidad", sellingUnitOf(variant, tienda)],
    [
      "Tipo de cambio",
      `FIX ${num(fx.mxnPerUsd)} × ${1 + FX_BUFFER} = ${num(rate)} MXN/USD (${fx.source})`,
    ],
  ];
  const perUnit = [
    {
      label: variant.laserFormatId ? "Costo por hoja" : "Costo",
      usd: unitUsd,
    },
    { label: `Utilidad ${pct(rates.utilidad)}`, usd: sale * rates.utilidad },
    { label: `Comisión ${pct(rates.comision)}`, usd: sale * rates.comision },
    { label: "Precio de venta", usd: sale, total: true },
  ];
  const rows: BreakdownRow[] = [
    ...perUnit.map((r) => ({ ...r, mxn: pack(r.usd) })),
    { label: "Subtotal (redondeado)", mxn: subtotal, total: true },
    { label: `IVA ${pct(IVA_RATE)} (con redondeo)`, mxn: price - subtotal },
    { label: "Total (redondeado)", mxn: price, total: true },
  ];
  return (
    <InternalBreakdown
      facts={facts}
      rows={rows}
      unitLabel={variant.laserFormatId ? "USD/hoja" : "USD/unidad"}
      orderLabel={variant.laserFormatId ? "MXN paquete" : "MXN unidad"}
      testId="tienda-cost-breakdown"
      className={className}
    />
  );
}
