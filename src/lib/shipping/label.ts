// Shipping labels (guías) through Envia: the pure parts. Envia needs the
// street and its number apart, 10-digit phones and a complete sender.
import type { ShippingSettings } from "@/lib/settings/schema";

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

/**
 * The next business day after `now` in Monterrey (Mon–Fri), YYYY-MM-DD:
 * the default pickup day (carriers book pickups at least a day ahead).
 */
export function nextBusinessDay(now: Date): string {
  const d = new Date(`${mtyToday(now)}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

export const PICKUP_HOURS = { from: 9, to: 18 } as const;

/** "jue 11 de dic, 9:00–18:00". */
export function pickupText(p: {
  date: string;
  timeFrom: number;
  timeTo: number;
}): string {
  const day = new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${p.date}T12:00:00Z`));
  return `${day}, ${p.timeFrom}:00–${p.timeTo}:00`;
}
