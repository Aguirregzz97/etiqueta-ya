"use server";

// Cart → order → Stripe Checkout Session. Everything is recomputed here:
// the browser only says which guest items it holds.
import { unstable_rethrow } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import { getBillingProfile } from "@/lib/invoicing/server";
import { designFileIdOf } from "@/lib/cart/kinds/digital-label";
import { isForeignKeyViolation } from "@/lib/db/errors";
import { loadAccountCart } from "@/lib/cart/server";
import {
  ensureGuestId,
  getRequester,
  usableDesignFileIds,
} from "@/lib/design-files/server";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettingsStrict } from "@/lib/settings/server";
import { deliverySchema } from "@/lib/shipping/delivery";
import type { ShippingOffer } from "@/lib/shipping/choices";
import { getStripe, requestOrigin } from "@/lib/stripe/server";
import {
  MAX_CHECKOUT_CENTAVOS,
  buildOrderLines,
  orderTotalCentavos,
  stripeLineItems,
  type LineProblem,
} from "./build";
import { parseGuestItems } from "./guest-items";
import { cancelPendingOrder, insertOrder, setStripeSession } from "./server";

export type StartCheckoutResult =
  | { ok: true; clientSecret: string; orderId: string }
  | {
      ok: false;
      error: "empty" | "problems" | "too-large" | "server";
      problems?: LineProblem[];
    };

const DAY_S = 24 * 60 * 60;

export async function startCheckout(
  guestItems: unknown,
  deliveryRaw: unknown,
): Promise<StartCheckoutResult> {
  try {
    const parsedDelivery = deliverySchema.safeParse(deliveryRaw);
    if (!parsedDelivery.success) return { ok: false, error: "server" };
    const delivery = parsedDelivery.data;
    const who = await getRequester();
    const signedIn = who.userId !== null;
    const { items, problems: parseProblems } = signedIn
      ? { items: await loadAccountCart(who.userId!), problems: [] }
      : parseGuestItems(guestItems);

    const designIds = items
      .map(designFileIdOf)
      .filter((id): id is string => id !== null);
    const [usable, fx, { settings }] = await Promise.all([
      usableDesignFileIds(designIds, who),
      getUsdMxnRate(),
      getSettingsStrict(),
    ]);
    const { lines, problems } = buildOrderLines(
      items,
      { mxnPerUsd: fx.mxnPerUsd, settings },
      usable,
    );
    const allProblems = [...parseProblems, ...problems];
    if (allProblems.length > 0) {
      return { ok: false, error: "problems", problems: allProblems };
    }
    if (lines.length === 0) return { ok: false, error: "empty" };
    // Shipping is priced in the payment form, for the address the customer
    // enters (quoteCheckoutShipping), always by our server. Until then the
    // session has no shipping option and the form doesn't let them pay.
    const shippingCentavos = 0;
    const offers: ShippingOffer[] | null =
      delivery.method === "shipping" ? [] : null;
    const totalCentavos = orderTotalCentavos(lines) + shippingCentavos;
    if (totalCentavos > MAX_CHECKOUT_CENTAVOS) {
      return { ok: false, error: "too-large" };
    }

    const stripe = getStripe();
    if (!stripe) {
      console.error("checkout: STRIPE_SECRET_KEY is not set");
      return { ok: false, error: "server" };
    }

    const email = signedIn ? ((await getSession())?.user.email ?? null) : null;
    // Signed-in customers with datos de facturación get their own invoice
    // on delivery (the rest go in the month's factura global).
    const profile = who.userId
      ? await getBillingProfile(who.userId).catch((error) => {
          console.error("checkout: billing profile unreadable:", error);
          return null;
        })
      : null;
    // Guests need the cookie to see their order page afterwards.
    const ownerGuestId = signedIn ? null : await ensureGuestId();
    const orderId = crypto.randomUUID();
    try {
      await insertOrder({
        id: orderId,
        ownerUserId: who.userId,
        ownerGuestId,
        email,
        totalCentavos,
        fulfillment: delivery.method,
        shippingCentavos,
        shippingPostalCode: null,
        shippingOffers: offers,
        billing: profile?.facturapiCustomerId
          ? {
              rfc: profile.rfc,
              legalName: profile.legalName,
              zip: profile.zip,
              taxSystem: profile.taxSystem,
              cfdiUse: profile.cfdiUse,
              email: profile.email,
              facturapiCustomerId: profile.facturapiCustomerId,
            }
          : null,
        lines,
      });
    } catch (error) {
      // The daily cleanup deleted a design after the check above (one
      // statement, so nothing was written): same answer as the check.
      if (!isForeignKeyViolation(error)) throw error;
      const stillUsable = await usableDesignFileIds(designIds, who);
      const gone = lines.filter(
        (l) => l.designFileId !== null && !stillUsable.has(l.designFileId),
      );
      if (gone.length === 0) throw error;
      return {
        ok: false,
        error: "problems",
        problems: gone.map((l) => ({
          lineId: l.cartLineId,
          reason: "design-unavailable" as const,
        })),
      };
    }

    try {
      const origin = await requestOrigin();
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          currency: "mxn",
          locale: "es-419",
          line_items: stripeLineItems(lines),
          // Cards only: payment is immediate (no delayed methods).
          allowed_payment_method_types: ["card"],
          phone_number_collection: { enabled: true },
          ...(email ? { customer_email: email } : {}),
          client_reference_id: orderId,
          metadata: { orderId, fulfillment: delivery.method },
          ...(delivery.method === "shipping"
            ? { shipping_address_collection: { allowed_countries: ["MX"] } }
            : {}),
          // Stripe's form, embedded in our cart page: card data goes from
          // the customer's browser to Stripe, never through our servers.
          ui_mode: "form",
          return_url: `${origin}/pedido/${orderId}`,
          // Stripe's maximum is 24 h; stay a minute under it.
          expires_at: Math.floor(Date.now() / 1000) + DAY_S - 60,
        },
        { idempotencyKey: `checkout-${orderId}` },
      );
      if (!session.client_secret)
        throw new Error("Stripe returned no client secret");
      await setStripeSession(orderId, session.id);
      return { ok: true, clientSecret: session.client_secret, orderId };
    } catch (error) {
      await cancelPendingOrder(orderId);
      throw error;
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("checkout: could not start:", error);
    return { ok: false, error: "server" };
  }
}
