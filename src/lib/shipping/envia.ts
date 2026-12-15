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

export interface Place {
  city: string;
  state: string;
  postalCode: string;
}

/** City and state of a Mexican postal code; null when it doesn't exist. */
export async function place(postalCode: string): Promise<Place | null> {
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

/** Envia refused (its message, in Spanish when it gives one). */
export class EnviaError extends Error {}

async function call<T>(path: string, body: unknown, meta: string): Promise<T> {
  const token = enviaToken();
  if (!token)
    throw new EnviaError("Envia no está configurado (ENVIA_API_TOKEN).");
  const res = await fetch(`${shippingApi()}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    // Buying a label can take a while at some carriers.
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => null)) as {
    meta?: string;
    data?: T[];
    error?: { message?: string; description?: string };
  } | null;
  if (json?.meta === meta && Array.isArray(json.data) && json.data[0])
    return json.data[0];
  // Only an explicit refusal means nothing happened. A server error or an
  // answer we can't read may come after Envia did act (a label bought):
  // that's an unknown result, not a refusal.
  const refusal = json?.error?.message || json?.error?.description;
  if (res.status < 500 && (refusal || json?.meta === "error"))
    throw new EnviaError(
      refusal || `Envia rechazó la solicitud (${res.status}).`,
    );
  throw new Error(`envia: unexpected answer (HTTP ${res.status})`);
}

export interface LabelAddress {
  name: string;
  company?: string;
  email?: string;
  phone: string;
  street: string;
  number: string;
  district?: string;
  city: string;
  state: string;
  postalCode: string;
  reference?: string;
}

export interface CreatedLabel {
  carrier: string;
  service: string;
  shipmentId?: number;
  trackingNumber: string;
  trackUrl?: string;
  label: string;
  totalPrice?: number;
  currency?: string;
}

/** Buys a label (charges the Envia balance). */
export function createLabel(input: {
  origin: LabelAddress;
  destination: LabelAddress;
  parcels: Parcel[];
  carrier: string;
  service: string;
  reference: string;
  print: { printFormat: string; printSize: string };
}): Promise<CreatedLabel> {
  const address = (a: LabelAddress) => ({ ...a, country: "MX" });
  return call<CreatedLabel>(
    "/ship/generate/",
    {
      origin: address(input.origin),
      destination: address(input.destination),
      packages: input.parcels.map((p) => ({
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
      shipment: {
        type: 1,
        carrier: input.carrier,
        service: input.service,
        orderReference: input.reference,
      },
      settings: { ...input.print, currency: "MXN" },
    },
    "generate",
  );
}

/** Cancels a label; Envia returns its cost to the balance. */
export function cancelLabel(input: {
  carrier: string;
  trackingNumber: string;
}): Promise<{ refundedAmount?: number; balanceReturned?: number }> {
  return call("/ship/cancel/", input, "cancel");
}

/** Books a carrier pickup at the origin. */
export function schedulePickup(input: {
  origin: LabelAddress;
  carrier: string;
  date: string;
  timeFrom: number;
  timeTo: number;
  trackingNumbers: string[];
  totalPackages: number;
  totalWeightKg: number;
}): Promise<{ confirmation?: string; status?: string }> {
  return call(
    "/ship/pickup/",
    {
      origin: { ...input.origin, country: "MX" },
      shipment: {
        type: 1,
        carrier: input.carrier,
        pickup: {
          carrier: input.carrier,
          date: input.date,
          timeFrom: input.timeFrom,
          timeTo: input.timeTo,
          totalPackages: input.totalPackages,
          totalWeight: input.totalWeightKg,
          weightUnit: "KG",
          trackingNumbers: input.trackingNumbers,
        },
      },
    },
    "pickup",
  );
}

export interface EnviaTracking {
  trackingNumber: string;
  /** Envia's status ("Picked Up", "Delivered"…). */
  status: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  /** Oldest first; the carrier's own wording. */
  eventHistory?: {
    event?: string;
    description?: string;
    location?: string;
    date?: string;
  }[];
}

/** A guía's current status and its scans ("Sincronizar con Estafeta"). */
export function trackShipment(trackingNumber: string): Promise<EnviaTracking> {
  return call<EnviaTracking>(
    "/ship/generaltrack/",
    { trackingNumbers: [trackingNumber] },
    "generaltrack",
  );
}
