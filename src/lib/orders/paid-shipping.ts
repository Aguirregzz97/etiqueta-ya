// What a completed Checkout Session charged for shipping (pure). The
// customer picks among the options our server quoted for their address, so
// the charge is checked against those offers, for the address Stripe
// collected, and the matching one is frozen on the order. Money already
// taken never leaves an order unpaid: when the products add up but the
// shipping doesn't match a quote, the order is paid with a staff warning.
import type { OrderShipping, ShippingOffer } from "@/lib/shipping/choices";
import type { Fulfillment } from "@/lib/shipping/delivery";
import { toCentavos } from "./build";

export interface PaidShippingFields {
  shippingCentavos: number;
  totalCentavos: number;
  /** The quote behind the charge; null when none matched (see issue). */
  shippingQuote: OrderShipping | null;
  shippingPostalCode: string | null;
  /** Staff warning when the shipping charged matched no quote. */
  shippingIssue: string | null;
}

export type PaidShipping =
  | { ok: true; fields: PaidShippingFields | null }
  | { ok: false; reason: string };

const mxn = (centavos: number) =>
  (centavos / 100).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });

export function paidShipping(
  order: {
    fulfillment: Fulfillment;
    /** Products + the shipping it was created with. */
    totalCentavos: number;
    shippingCentavos: number;
    shippingOffers: ShippingOffer[] | null;
  },
  session: {
    amount_total: number | null;
    currency: string | null;
    shipping_cost?: { amount_total: number } | null;
    collected_information?: {
      shipping_details?: {
        address?: { postal_code?: string | null } | null;
      } | null;
    } | null;
  },
): PaidShipping {
  const charged = session.amount_total;
  if (session.currency !== "mxn" || charged === null)
    return { ok: false, reason: `charged ${charged} ${session.currency}` };
  if (order.fulfillment === "pickup")
    return charged === order.totalCentavos
      ? { ok: true, fields: null }
      : {
          ok: false,
          reason: `charged ${charged}, order ${order.totalCentavos}`,
        };

  const shipping = session.shipping_cost?.amount_total ?? 0;
  const products = order.totalCentavos - order.shippingCentavos;
  // The products are ours to check: if they don't add up, it isn't this
  // order's payment as we priced it.
  if (charged !== products + shipping)
    return {
      ok: false,
      reason: `charged ${charged}, products ${products} + shipping ${shipping}`,
    };

  // Orders from before offers: the shipping they were created with.
  if (order.shippingOffers === null)
    return shipping === order.shippingCentavos
      ? { ok: true, fields: null }
      : {
          ok: false,
          reason: `shipping ${shipping}, order ${order.shippingCentavos}`,
        };

  const postalCode =
    session.collected_information?.shipping_details?.address?.postal_code?.trim() ||
    null;
  // Newest first: the last quote for the address the customer ended with.
  for (const offer of [...order.shippingOffers].reverse()) {
    if (offer.postalCode !== postalCode) continue;
    const choice = offer.choices.find((c) => toCentavos(c.mxn) === shipping);
    if (choice)
      return {
        ok: true,
        fields: {
          shippingCentavos: shipping,
          totalCentavos: charged,
          shippingQuote: {
            ...choice,
            source: offer.source,
            extraMxn: offer.extraMxn,
            parcels: offer.parcels,
          },
          shippingPostalCode: postalCode,
          shippingIssue: null,
        },
      };
  }
  return {
    ok: true,
    fields: {
      shippingCentavos: shipping,
      totalCentavos: charged,
      shippingQuote: null,
      shippingPostalCode: postalCode,
      shippingIssue: `Se cobró ${mxn(shipping)} de envío sin una cotización para el CP ${postalCode ?? "(sin CP)"}. Revisa el envío antes de mandarlo; si no cubre el costo, contacta al cliente o reembolsa la diferencia.`,
    },
  };
}
