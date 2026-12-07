// What shipping costs. Pure. Today a flat price from the settings; pricing
// by destination (postal code) replaces the body of shippingQuote only.
import type { ShippingSettings } from "@/lib/settings/schema";

export const POSTAL_CODE_RE = /^\d{5}$/;

export function isPostalCode(value: unknown): value is string {
  return typeof value === "string" && POSTAL_CODE_RE.test(value);
}

/** Shipping to this CP in MXN, IVA included; null when the CP is invalid. */
export function shippingQuote(
  postalCode: string,
  settings: ShippingSettings,
): number | null {
  if (!isPostalCode(postalCode)) return null;
  return settings.flatMxn;
}
