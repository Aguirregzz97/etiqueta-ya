// From a USD list price to the MXN price a customer pays: utilidad and
// comisión as shares of the sale price (like the digital labels), the live
// exchange rate with its safety buffer, and IVA. Pure.
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import type { ProfitRates } from "@/lib/settings/schema";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * List USD → sale USD (before IVA), including utilidad and comisión.
 *
 * Rounded to 4 decimals: public pages send this price to the browser
 * (publicSettingsOf), and all its decimals would give away the cost and the
 * rates. Rounded here, for everyone, so checkout charges what they showed.
 */
export function saleUsd(listUsd: number, rates: ProfitRates): number {
  return (
    Math.round((listUsd / (1 - rates.utilidad - rates.comision)) * 1e4) / 1e4
  );
}

/** Sale USD (before IVA) → MXN with IVA, rounded to centavos. */
export function salePriceMxn(soldUsd: number, mxnPerUsd: number): number {
  return round2(soldUsd * mxnPerUsd * (1 + FX_BUFFER) * (1 + IVA_RATE));
}
