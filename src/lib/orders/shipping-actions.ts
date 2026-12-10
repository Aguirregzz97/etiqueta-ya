"use server";

// Stripe's payment form asks for shipping options once the customer's
// address is complete (and again when it changes): we quote that order's
// boxes to the address's postal code and replace the session's options.
// Only the buyer's browser can ask, only while the order is being paid.
import { unstable_rethrow } from "next/navigation";
import { getRequester } from "@/lib/design-files/server";
import { getSettingsStrict } from "@/lib/settings/server";
import { quoteShipping } from "@/lib/shipping/server";
import { getStripe } from "@/lib/stripe/server";
import type { ShippingOffer } from "@/lib/shipping/choices";
import {
  MAX_CHECKOUT_CENTAVOS,
  stripeShippingOptions,
  toCentavos,
} from "./build";
import {
  addShippingOffer,
  findOrderForRequester,
  getShipLines,
  getStripeSessionId,
  newestShippingOffer,
} from "./server";

/** The shape Stripe's runServerUpdate expects from our callback. */
export type CheckoutShippingResult =
  | { type: "object"; value: { succeeded: true } }
  | { type: "error"; message: string };

const UNAVAILABLE =
  "No pudimos calcular el envío en este momento. Intenta de nuevo en unos minutos, elige recoger en Monterrey o escríbenos.";

const TOO_LARGE =
  "Con el envío, tu pedido pasa del máximo que podemos cobrar en línea. Escríbenos y lo armamos contigo.";
// The browser ignores it: it's waiting for the newer address's quote.
const SUPERSEDED = "Tu dirección cambió; calculando de nuevo.";

const fail = (message: string): CheckoutShippingResult => ({
  type: "error",
  message,
});

export async function quoteCheckoutShipping(
  orderId: unknown,
  address: unknown,
): Promise<CheckoutShippingResult> {
  try {
    const a = (address ?? {}) as { country?: unknown; postal_code?: unknown };
    if (a.country !== "MX") return fail("Solo enviamos dentro de México.");
    const postalCode =
      typeof a.postal_code === "string" ? a.postal_code.trim() : "";

    const order = await findOrderForRequester(orderId, await getRequester());
    if (
      !order ||
      order.status !== "pending" ||
      order.fulfillment !== "shipping"
    )
      return fail("Este pago ya no está activo. Vuelve al carrito.");
    const sessionId = await getStripeSessionId(order.id);
    const stripe = getStripe();
    if (!sessionId || !stripe) return fail(UNAVAILABLE);

    const [{ settings }, lines] = await Promise.all([
      getSettingsStrict(),
      getShipLines(order.id),
    ]);
    const result = await quoteShipping(lines, postalCode, settings);
    if (!result.ok)
      return fail(
        result.error === "postal-code"
          ? "No encontramos ese código postal. Revísalo, por favor."
          : UNAVAILABLE,
      );
    const { quote, parcels } = result;
    // Stripe can't charge past its maximum: only choices that keep the
    // order under it (else the large-order message).
    const products = order.totalCentavos - order.shippingCentavos;
    const choices = quote.choices.filter(
      (c) => products + toCentavos(c.mxn) <= MAX_CHECKOUT_CENTAVOS,
    );
    if (choices.length === 0) return fail(TOO_LARGE);

    // Offer recorded first: whatever Stripe ends up charging was offered.
    const offer: ShippingOffer = {
      ...quote,
      choices,
      id: crypto.randomUUID(),
      postalCode,
      extraMxn: quote.source === "envia" ? settings.envio.extraMxn : 0,
      parcels,
      at: new Date().toISOString(),
    };
    if (!(await addShippingOffer(order.id, offer)))
      return fail("Este pago ya no está activo. Vuelve al carrito.");
    // Only the newest quote may set Stripe's options: an older one that
    // finishes late (a slow route, the address edited meanwhile) steps
    // aside, and if it updated Stripe after the newer one, it puts the
    // newer one's options back.
    if ((await newestShippingOffer(order.id))?.id !== offer.id)
      return fail(SUPERSEDED);
    await stripe.checkout.sessions.update(sessionId, {
      shipping_options: stripeShippingOptions(offer.choices),
    });
    const newest = await newestShippingOffer(order.id);
    if (newest && newest.id !== offer.id) {
      await stripe.checkout.sessions.update(sessionId, {
        shipping_options: stripeShippingOptions(newest.choices),
      });
      return fail(SUPERSEDED);
    }
    return { type: "object", value: { succeeded: true } };
  } catch (error) {
    unstable_rethrow(error);
    console.error("checkout: shipping quote failed:", error);
    return fail(UNAVAILABLE);
  }
}
