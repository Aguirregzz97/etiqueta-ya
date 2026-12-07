// Applying a Checkout Session's outcome to its order, from either side: the
// Stripe webhook, or the order page when the customer comes back from
// Checkout (so a slow or broken webhook doesn't leave them on "Confirmando
// tu pago…"). Both go through handleCheckoutEvent, whose status changes only
// apply from the expected status, so whichever comes second does nothing.
import "server-only";
import type Stripe from "stripe";
import { ensurePaidEvent } from "./events";
import { sendPaidConfirmation, sendShopEmail } from "./notify";
import { runPaidEffects } from "./on-paid";
import {
  getOrder,
  getStripeSessionId,
  removeOrderedCartLines,
  transitionOrder,
} from "./server";
import type { OrderRecord } from "./types";
import {
  eventForSession,
  handleCheckoutEvent,
  type WebhookDeps,
} from "./webhook";
import { getStripe } from "@/lib/stripe/server";

/** The real operations behind handleCheckoutEvent; links in emails use `origin`. */
export function checkoutDeps(origin: string): WebhookDeps {
  return {
    getOrder,
    transition: transitionOrder,
    // Throws when the shop email fails: the webhook answers 500 so Stripe
    // redelivers; the order page just logs it.
    onPaid: (paid) =>
      runPaidEffects(paid, {
        removeCartLines: removeOrderedCartLines,
        ensurePaidEvent,
        sendShopEmail: (o) => sendShopEmail(o, origin),
        sendConfirmation: (id) => sendPaidConfirmation(id, origin),
        log: (message, error) => console.error(message, error ?? ""),
      }),
    log: (message) => console.error(message),
  };
}

/**
 * Whether the order page should ask Stripe about this order: only while it
 * waits for its payment. Email retries for a paid order stay with Stripe's
 * webhook redelivery and the panel, so a page view never sends them.
 */
export function needsStripeCheck(order: OrderRecord): boolean {
  return order.status === "pending";
}

/** What Stripe said about the order's Checkout Session; null when it couldn't be asked. */
export type SessionState = Stripe.Checkout.Session.Status | null;

/**
 * Asks Stripe for the order's Checkout Session and applies its state. Best
 * effort: a failure is logged, and the caller re-reads the order to show
 * whatever was applied.
 */
export async function confirmWithStripe(
  order: OrderRecord,
  origin: string,
): Promise<SessionState> {
  const stripe = getStripe();
  if (!stripe || !needsStripeCheck(order)) return null;
  let state: SessionState = null;
  try {
    const sessionId = await getStripeSessionId(order.id);
    if (!sessionId) return null;
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    // Only this order's own session (the id came from our row, but be sure).
    if (session.metadata?.orderId !== order.id) return null;
    state = session.status;
    const event = eventForSession(session);
    if (event) await handleCheckoutEvent(event, checkoutDeps(origin));
  } catch (error) {
    console.error(`orders: could not confirm ${order.id} with Stripe:`, error);
  }
  return state;
}
