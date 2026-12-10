import "server-only";
// Envia.com's API (docs.envia.com): postal code → city/state (Geocodes, no
// token) and one rate request per carrier (Shipping API). Production
// deploys use the production API; everything else the sandbox. The token
// is ENVIA_API_TOKEN (sandbox key outside production).
import type { ShippingCarrier } from "@/lib/settings/schema";
import type { EnviaRate } from "./choices";
import type { Parcel } from "./packages";

const TIMEOUT_MS = 8000;

export function enviaToken(): string | undefined {
  return process.env.ENVIA_API_TOKEN || undefined;
}

const shippingApi = () =>
  process.env.VERCEL_ENV === "production"
    ? "https://api.envia.com"
    : "https://api-test.envia.com";

interface Place {
  city: string;
  state: string;
  postalCode: string;
}

/** City and state of a Mexican postal code; null when it doesn't exist. */
async function place(postalCode: string): Promise<Place | null> {
  const res = await fetch(
    `https://geocodes.envia.com/zipcode/MX/${postalCode}`,
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (!res.ok) throw new Error(`envia geocodes: HTTP ${res.status}`);
  const [hit] = (await res.json()) as {
    locality?: string;
    state?: { code?: { "2digit"?: string } };
  }[];
  const city = hit?.locality;
  const state = hit?.state?.code?.["2digit"];
  return city && state ? { city, state, postalCode } : null;
}

async function carrierRates(
  token: string,
  carrier: ShippingCarrier,
  origin: Place,
  destination: Place,
  parcels: Parcel[],
): Promise<EnviaRate[]> {
  const address = (p: Place) => ({
    city: p.city,
    state: p.state,
    country: "MX",
    postalCode: p.postalCode,
  });
  const res = await fetch(`${shippingApi()}/ship/rate/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      origin: address(origin),
      destination: address(destination),
      packages: parcels.map((p) => ({
        type: "box",
        content: "Etiquetas",
        amount: 1,
        declaredValue: 0,
        weight: p.weightKg,
        weightUnit: "KG",
        lengthUnit: "CM",
        dimensions: {
          length: p.lengthCm,
          width: p.widthCm,
          height: p.heightCm,
        },
      })),
      shipment: { carrier, type: 1 },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as {
    meta?: string;
    data?: EnviaRate[];
  } | null;
  // A carrier that can't serve this route answers meta "error": no rates.
  return res.ok && body?.meta === "rate" && Array.isArray(body.data)
    ? body.data
    : [];
}

export type EnviaRatesResult =
  { ok: true; rates: EnviaRate[] } | { ok: false; error: "postal-code" };

/**
 * Every allowed carrier's rates for these boxes, asked in parallel. Throws
 * when Envia can't be reached (the caller tells the customer).
 */
export async function enviaRates({
  token,
  originPostalCode,
  postalCode,
  parcels,
  carriers,
}: {
  token: string;
  originPostalCode: string;
  postalCode: string;
  parcels: Parcel[];
  carriers: ShippingCarrier[];
}): Promise<EnviaRatesResult> {
  const [origin, destination] = await Promise.all([
    place(originPostalCode),
    place(postalCode),
  ]);
  if (!destination) return { ok: false, error: "postal-code" };
  if (!origin) throw new Error("envia: the origin postal code doesn't exist");
  const settled = await Promise.allSettled(
    carriers.map((c) => carrierRates(token, c, origin, destination, parcels)),
  );
  const failed = settled.filter((s) => s.status === "rejected");
  if (failed.length === settled.length)
    throw (failed[0] as PromiseRejectedResult).reason;
  return {
    ok: true,
    rates: settled.flatMap((s) => (s.status === "fulfilled" ? s.value : [])),
  };
}
