// How an order reaches the customer: picked up in Monterrey or shipped.
// Pure: shared by the cart, checkout, the webhook, pages and emails.
import { z } from "zod";
import { POSTAL_CODE_RE } from "./quote";

export const FULFILLMENTS = ["pickup", "shipping"] as const;
export type Fulfillment = (typeof FULFILLMENTS)[number];

export function isFulfillment(value: unknown): value is Fulfillment {
  return (FULFILLMENTS as readonly unknown[]).includes(value);
}

/** What the cart sends to checkout. */
export const deliverySchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("pickup") }),
  z.object({
    method: z.literal("shipping"),
    postalCode: z.string().regex(POSTAL_CODE_RE),
  }),
]);
export type Delivery = z.infer<typeof deliverySchema>;

/** The address Stripe collected (a colonia usually comes in line2). */
export interface ShippingAddress {
  name: string | null;
  line1: string | null;
  line2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
}

interface StripeShippingDetails {
  name?: string | null;
  address?: {
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
  } | null;
}

/** From a Checkout Session's `collected_information.shipping_details`. */
export function addressFromStripe(
  details: StripeShippingDetails | null | undefined,
): ShippingAddress | null {
  const a = details?.address;
  if (!a) return null;
  return {
    name: details?.name ?? null,
    line1: a.line1 ?? null,
    line2: a.line2 ?? null,
    city: a.city ?? null,
    state: a.state ?? null,
    postalCode: a.postal_code ?? null,
    country: a.country ?? null,
  };
}

/** The address as lines for a page or an email. */
export function addressLines(a: ShippingAddress): string[] {
  const place = [a.postalCode, [a.city, a.state].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join(" ");
  return [a.name, a.line1, a.line2, place].filter(
    (line): line is string => !!line,
  );
}

/** The CP we priced differs from the one in the address Stripe collected. */
export function postalCodeMismatch(o: {
  fulfillment: Fulfillment;
  shippingPostalCode: string | null;
  shippingAddress: ShippingAddress | null;
}): { quoted: string; actual: string } | null {
  if (o.fulfillment !== "shipping") return null;
  const quoted = o.shippingPostalCode;
  const actual = o.shippingAddress?.postalCode?.trim() ?? null;
  if (!quoted || !actual || quoted === actual) return null;
  return { quoted, actual };
}

/** What staff enter when marking a shipping order "Enviado". */
export interface Shipment {
  carrier?: string;
  trackingNumber?: string;
}
