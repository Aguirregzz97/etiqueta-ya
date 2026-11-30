// Server-side only: reads BANXICO_TOKEN. Import types from client code, never values.
import { FALLBACK_MXN_PER_USD } from "@/lib/configurator/pricing-config";

export interface ExchangeRate {
  mxnPerUsd: number;
  source: "banxico" | "fallback";
  /** Banxico's date as published (dd/mm/yyyy), or null for the fallback. */
  date: string | null;
}

/** Series SF43718: tipo de cambio FIX, pesos por dólar. */
export const BANXICO_FIX_URL =
  "https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/oportuno";

const REVALIDATE_SECONDS = 60 * 60 * 12;
const TIMEOUT_MS = 5000;

interface BanxicoResponse {
  bmx?: { series?: { datos?: { fecha?: unknown; dato?: unknown }[] }[] };
}

export async function getUsdMxnRate(
  fetchImpl: typeof fetch = fetch,
  token: string | undefined = process.env.BANXICO_TOKEN,
): Promise<ExchangeRate> {
  const fallback: ExchangeRate = {
    mxnPerUsd: FALLBACK_MXN_PER_USD,
    source: "fallback",
    date: null,
  };
  if (!token) return fallback;
  try {
    const res = await fetchImpl(BANXICO_FIX_URL, {
      headers: { "Bmx-Token": token, Accept: "application/json" },
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return fallback;
    const body = (await res.json()) as BanxicoResponse;
    const point = body.bmx?.series?.[0]?.datos?.[0];
    const value = Number.parseFloat(String(point?.dato).replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0) return fallback;
    return {
      mxnPerUsd: value,
      source: "banxico",
      date: typeof point?.fecha === "string" ? point.fecha : null,
    };
  } catch {
    return fallback;
  }
}
