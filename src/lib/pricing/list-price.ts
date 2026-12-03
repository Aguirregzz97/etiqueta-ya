// From a USD list price to the MXN price a customer pays: the agent
// commission (as a share of the price, like the digital labels), the live
// exchange rate with its safety buffer, and IVA. Pure.
import {
  AGENT_COMMISSION,
  FX_BUFFER,
  IVA_RATE,
} from "@/lib/configurator/pricing-config";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** List USD → sale USD (before IVA), including the agent commission. */
export function saleUsd(listUsd: number): number {
  return listUsd / (1 - AGENT_COMMISSION);
}

/** List USD → MXN with IVA, rounded to centavos. */
export function listPriceMxn(listUsd: number, mxnPerUsd: number): number {
  return round2(
    saleUsd(listUsd) * mxnPerUsd * (1 + FX_BUFFER) * (1 + IVA_RATE),
  );
}
