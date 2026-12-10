import "server-only";
// Shipping for a set of order lines to a postal code: live Envia quotes
// only. Without Envia (not configured, down, no carrier for the route)
// there is no price, and the customer is told so.
import type { Settings } from "@/lib/settings/schema";
import {
  NOTHING_TO_SHIP,
  shippingChoices,
  type EnviaRate,
  type ShippingQuote,
} from "./choices";
import { enviaRates, enviaToken } from "./envia";
import { parcelsFor, type Parcel, type ShipLine } from "./packages";
import { isPostalCode } from "./quote";

// Carriers' rates by route and boxes, for 10 minutes: the payment form
// asks again on each address change (and the same address re-entered).
const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 500;
const cache = new Map<string, { at: number; rates: EnviaRate[] | null }>();

function remember(key: string, rates: EnviaRate[] | null) {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), rates });
}

export type ShippingQuoteResult =
  | { ok: true; quote: ShippingQuote; parcels: Parcel[] }
  | { ok: false; error: "postal-code" | "unavailable" };

export async function quoteShipping(
  lines: ShipLine[],
  postalCode: string,
  settings: Settings,
): Promise<ShippingQuoteResult> {
  if (!isPostalCode(postalCode)) return { ok: false, error: "postal-code" };
  const env = settings.envio;
  const parcels = parcelsFor(lines, settings);
  if (parcels.length === 0)
    return {
      ok: true,
      quote: { source: "none", choices: [NOTHING_TO_SHIP] },
      parcels,
    };
  const unavailable = { ok: false as const, error: "unavailable" as const };
  const token = enviaToken();
  if (!token) {
    console.error("shipping: ENVIA_API_TOKEN is not set; can't quote");
    return unavailable;
  }

  const key = JSON.stringify([
    env.originPostalCode,
    postalCode,
    parcels,
    [...env.carriers].sort(),
  ]);
  let rates: EnviaRate[] | null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    rates = hit.rates;
  } else {
    try {
      const result = await enviaRates({
        token,
        originPostalCode: env.originPostalCode,
        postalCode,
        parcels,
        carriers: env.carriers,
      });
      rates = result.ok ? result.rates : null;
      // An empty answer may be a passing failure: ask again next time.
      if (rates === null || rates.length > 0) remember(key, rates);
    } catch (error) {
      console.error("shipping: Envia didn't answer:", error);
      return unavailable;
    }
  }
  // null: Envia doesn't know this postal code.
  if (rates === null) return { ok: false, error: "postal-code" };
  const choices = shippingChoices(rates, env);
  if (choices.length === 0) {
    console.warn(`shipping: no carrier quoted ${postalCode}`);
    return unavailable;
  }
  return { ok: true, quote: { source: "envia", choices }, parcels };
}
