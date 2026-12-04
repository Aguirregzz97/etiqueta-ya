// From a USD list price to the MXN price a customer pays: utilidad and
// comisión as shares of the sale price (like the digital labels), the live
// exchange rate with its safety buffer, and IVA. Pure.
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import type { ProfitRates } from "@/lib/settings/schema";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** List USD → sale USD (before IVA), including utilidad and comisión. */
export function saleUsd(listUsd: number, rates: ProfitRates): number {
  return listUsd / (1 - rates.utilidad - rates.comision);
}

/** List USD → MXN with IVA, rounded to centavos. */
export function listPriceMxn(
  listUsd: number,
  mxnPerUsd: number,
  rates: ProfitRates,
): number {
  return round2(
    saleUsd(listUsd, rates) * mxnPerUsd * (1 + FX_BUFFER) * (1 + IVA_RATE),
  );
}
