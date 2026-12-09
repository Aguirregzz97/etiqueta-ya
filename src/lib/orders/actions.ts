"use server";

// Cart → order → Stripe Checkout Session. Everything is recomputed here:
// the browser only says which guest items it holds.
import { unstable_rethrow } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import { parseItem } from "@/lib/cart/kinds";
import { designFileIdOf } from "@/lib/cart/kinds/digital-label";
import { isForeignKeyViolation } from "@/lib/db/errors";
import { loadAccountCart } from "@/lib/cart/server";
import { MAX_LINES, type CartItem } from "@/lib/cart/types";
import {
  ensureGuestId,
  getRequester,
  usableDesignFileIds,
} from "@/lib/design-files/server";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettingsStrict } from "@/lib/settings/server";
import { deliverySchema } from "@/lib/shipping/delivery";
import { shippingQuote } from "@/lib/shipping/quote";
import { getStripe, requestOrigin } from "@/lib/stripe/server";
import {
  MAX_CHECKOUT_CENTAVOS,
  buildOrderLines,
  orderTotalCentavos,
  stripeLineItems,
  stripeShippingParams,
  toCentavos,
  type LineProblem,
} from "./build";
import { cancelPendingOrder, insertOrder, setStripeSession } from "./server";

export type StartCheckoutResult =
  | { ok: true; url: string }
  | {
      ok: false;
      error: "empty" | "problems" | "too-large" | "postal-code" | "server";
      problems?: LineProblem[];
    };

const DAY_S = 24 * 60 * 60;

/** Guest items from the browser; invalid ones become problems, not silent drops. */
function parseGuestItems(raw: unknown): {
  items: CartItem[];
  problems: LineProblem[];
} {
  const items: CartItem[] = [];
  const problems: LineProblem[] = [];
  if (!Array.isArray(raw)) return { items, problems };
  for (const entry of raw.slice(0, MAX_LINES)) {
    const item = parseItem(entry);
    if (item) items.push(item);
    else {
      const id = (entry as { id?: unknown } | null)?.id;
      if (typeof id === "string") {
        problems.push({ lineId: id, reason: "unavailable" });
      }
    }
  }
  return { items, problems };
}

export async function startCheckout(
  guestItems: unknown,
  deliveryRaw: unknown,
): Promise<StartCheckoutResult> {
  try {
    const parsedDelivery = deliverySchema.safeParse(deliveryRaw);
    if (!parsedDelivery.success) return { ok: false, error: "postal-code" };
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
    // Re-priced here: the browser's shipping price is never trusted.
    let shippingCentavos = 0;
    if (delivery.method === "shipping") {
      const mxn = shippingQuote(delivery.postalCode, settings.envio);
      if (mxn === null) return { ok: false, error: "postal-code" };
      shippingCentavos = toCentavos(mxn);
    }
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
        shippingPostalCode:
          delivery.method === "shipping" ? delivery.postalCode : null,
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
          ...stripeShippingParams(
            delivery.method === "shipping" ? shippingCentavos : null,
          ),
          // Stripe's maximum is 24 h; stay a minute under it.
          expires_at: Math.floor(Date.now() / 1000) + DAY_S - 60,
          success_url: `${origin}/pedido/${orderId}`,
          cancel_url: `${origin}/carrito`,
        },
        { idempotencyKey: `checkout-${orderId}` },
      );
      if (!session.url) throw new Error("Stripe returned no session URL");
      await setStripeSession(orderId, session.id);
      return { ok: true, url: session.url };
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
