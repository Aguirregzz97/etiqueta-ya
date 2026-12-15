// Shipping labels (guías) through Envia: the pure parts. Envia needs the
// street and its number apart, 10-digit phones and a complete sender.
import {
  SHIPPING_CARRIERS,
  type ShippingSettings,
} from "@/lib/settings/schema";

export const SHIPMENT_STATUSES = ["creating", "created", "canceled"] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/** Labels print for a 4 × 6 in thermal printer. */
export const LABEL_PRINT = { printFormat: "PDF", printSize: "STOCK_4X6" };

/**
 * "Av. Insurgentes Sur 200" → street "Av. Insurgentes Sur", number "200".
 * The number is the last part that has a digit ("200", "#45", "12-B",
 * "Km 5"); with none, "S/N" (sin número), as Mexican addresses say.
 */
export function splitStreet(line1: string): { street: string; number: string } {
  const text = line1.trim().replace(/\s+/g, " ");
  const m =
    /^(.*?)[\s,]+(?:(?:no\.?|núm\.?|num\.?|#)\s*)?(#?\s*\d[\w-]*(?:\s*(?:int\.?|interior|depto\.?|dpto\.?)\s*[\w-]+)?)$/i.exec(
      text,
    );
  if (m && m[1].trim())
    return {
      street: m[1].replace(/[\s,#]+$/, "").trim(),
      number: m[2].replace(/^#\s*/, "").trim(),
    };
  return { street: text, number: "S/N" };
}

/** A Mexican phone as Envia wants it: the last 10 digits ("" if fewer). */
export function mxPhone(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

/** What the sender address still lacks for a label (empty: ready). */
export function originMissing(env: ShippingSettings): string[] {
  const o = env.origin;
  return [
    ["nombre", o.name],
    ["teléfono", o.phone],
    ["calle", o.street],
    ["número", o.number],
    ["colonia", o.district],
  ]
    .filter(([, v]) => !v.trim())
    .map(([label]) => label);
}

/**
 * A label still "creating" after this long had no answer from Envia (the
 * request gives up at 30 s); before it, it's just being bought.
 */
export const STUCK_AFTER_MS = 60_000;

/** Today in Monterrey, YYYY-MM-DD. */
export function mtyToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Monterrey",
  }).format(now);
}

/** A booked pickup whose day has passed (the carrier didn't come). */
export function pickupOverdue(
  pickup: { date: string } | null | undefined,
  today: string,
): boolean {
  return !!pickup && pickup.date < today;
}

/** The `n`th Monday (1-based) of a month, as its day of the month. */
function nthMonday(year: number, month: number, n: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((8 - first) % 7) + (n - 1) * 7;
}

/**
 * Mexico's federal rest days (Ley Federal del Trabajo, art. 74): New Year,
 * Constitution (1st Monday of Feb), Juárez (3rd Monday of Mar), Labor Day,
 * Independence, Revolution (3rd Monday of Nov), Christmas, and Oct 1 when a
 * president takes office (every six years from 2024). Carriers don't pick
 * up on them.
 */
export function isMxHoliday(date: string): boolean {
  const [y, m, d] = date.split("-").map(Number);
  if (
    (m === 1 && d === 1) ||
    (m === 5 && d === 1) ||
    (m === 9 && d === 16) ||
    (m === 12 && d === 25) ||
    (m === 10 && d === 1 && (y - 2024) % 6 === 0)
  )
    return true;
  return (
    (m === 2 && d === nthMonday(y, 2, 1)) ||
    (m === 3 && d === nthMonday(y, 3, 3)) ||
    (m === 11 && d === nthMonday(y, 11, 3))
  );
}

/** Monday to Friday and not a federal holiday. */
export function isBusinessDay(date: string): boolean {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6 && !isMxHoliday(date);
}

function businessDayAfter(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (!isBusinessDay(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}

/**
 * The next business day after `now` in Monterrey, YYYY-MM-DD: the first
 * day a pickup can be booked (carriers book them at least a day ahead).
 */
export function nextBusinessDay(now: Date): string {
  return businessDayAfter(mtyToday(now));
}

/**
 * The days a pickup can be booked on: the next two business days (Estafeta
 * takes them up to two business days ahead; Envia refuses later dates).
 */
export function pickupDays(now: Date): [string, string] {
  const first = nextBusinessDay(now);
  return [first, businessDayAfter(first)];
}

/** "lun 14 de dic". */
export function pickupDayText(date: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(",", "");
}

export const PICKUP_HOURS = { from: 9, to: 18 } as const;

/** "jue 11 de dic, 9:00–18:00". */
export function pickupText(p: {
  date: string;
  timeFrom: number;
  timeTo: number;
}): string {
  return `${pickupDayText(p.date)}, ${p.timeFrom}:00–${p.timeTo}:00`;
}

/**
 * Envia's public tracking page for a guía. The link Envia returned decides
 * where the label lives: a production one (envia.com) is used as is; the
 * sandbox's (test.envia.com) doesn't exist, so its dashboard's page on
 * dev.envia.com is used. Without one, `production` decides.
 */
export function trackingUrl(
  trackingNumber: string,
  stored: string | null,
  production: boolean,
): string {
  let host: string | null = null;
  try {
    host = stored ? new URL(stored).hostname : null;
  } catch {
    host = null;
  }
  if (stored && (host === "envia.com" || host === "www.envia.com"))
    return stored;
  const sandbox = host ? host.endsWith("envia.com") : !production;
  const base = sandbox ? "https://dev.envia.com" : "https://envia.com";
  return `${base}/es-MX/tracking?label=${encodeURIComponent(trackingNumber)}`;
}

/**
 * The tracking page for the guía a customer was given ("Marcar como
 * enviado"): the stored link of the order's Envia label with that number;
 * else, for a carrier Envia tracks for us (Estafeta), Envia's page for the
 * number. Null without a number, or for a carrier typed by hand that Envia
 * doesn't track (its page wouldn't find the guía).
 */
export function orderTrackingUrl(
  trackingNumber: string | null,
  carrier: string | null,
  shipments: { trackingNumber: string | null; trackUrl: string | null }[],
  production: boolean,
): string | null {
  const number = trackingNumber?.trim();
  if (!number) return null;
  const label = shipments.find((s) => s.trackingNumber?.trim() === number);
  if (label) return trackingUrl(number, label.trackUrl, production);
  const name = (carrier ?? "").normalize("NFKD").toLowerCase();
  const tracked = SHIPPING_CARRIERS.some((c) => name.includes(c));
  return tracked ? trackingUrl(number, null, production) : null;
}
