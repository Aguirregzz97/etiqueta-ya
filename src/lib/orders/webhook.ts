// Stripe Checkout webhook logic. The route passes in the database operations,
// so this file stays testable without a database.
import type Stripe from "stripe";
import {
  addressFromStripe,
  type ShippingAddress,
} from "@/lib/shipping/delivery";
import { paidShipping, type PaidShippingFields } from "./paid-shipping";
import { transitionFor } from "./transitions";
import type { OrderRecord, OrderStatus } from "./types";

export interface PaidFields {
  email: string | null;
  name: string | null;
  phone: string | null;
  stripePaymentIntentId: string | null;
  /** Shipping orders: the address Stripe collected. */
  shippingAddress: ShippingAddress | null;
}

/** On payment, a shipping order also records what shipping it paid. */
type TransitionFields = Partial<PaidFields & PaidShippingFields> & {
  paidAt?: Date;
};

export interface WebhookDeps {
  getOrder(id: string): Promise<OrderRecord | null>;
  /** UPDATE … WHERE status = from; false when it was already handled. */
  transition(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    fields: TransitionFields,
  ): Promise<boolean>;
  /** Cart cleanup and the shop email; must be safe to run twice. */
  onPaid(order: OrderRecord): Promise<void>;
  log(message: string): void;
  /** The clock (tests). */
  now?(): Date;
}

/** How long after payment the confirming side may still be sending emails. */
export const EMAIL_IN_FLIGHT_MS = 60 * 1000;

function emailMayBeInFlight(order: OrderRecord, now: Date): boolean {
  return (
    order.paidAt !== null &&
    now.getTime() - order.paidAt.getTime() < EMAIL_IN_FLIGHT_MS
  );
}

export function verifyStripeEvent(
  stripe: Stripe,
  body: string,
  signature: string | null,
  secret: string,
): Stripe.Event | null {
  if (!signature) return null;
  try {
    return stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return null;
  }
}

/**
 * The webhook event a Checkout Session's current state stands for, so the
 * order page can apply what Stripe says without waiting for the webhook:
 * "complete" is checkout.session.completed (paid, or unpaid for a delayed
 * method), "expired" is checkout.session.expired, and "open" is nothing yet.
 */
export function eventForSession(
  session: Stripe.Checkout.Session,
): Stripe.Event | null {
  const type =
    session.status === "complete"
      ? "checkout.session.completed"
      : session.status === "expired"
        ? "checkout.session.expired"
        : null;
  if (!type) return null;
  return { type, data: { object: session } } as unknown as Stripe.Event;
}

/** How long a paid order may go without its webhook before staff are warned. */
export const WEBHOOK_GRACE_MS = 10 * 60 * 1000;

/** True when the order was paid a while ago and no webhook for it ever came. */
export function webhookMissing(
  order: { status: OrderStatus; paidAt: Date | null },
  webhookAt: Date | null,
  now: Date = new Date(),
): boolean {
  if (order.status !== "paid" || webhookAt || !order.paidAt) return false;
  return now.getTime() - order.paidAt.getTime() > WEBHOOK_GRACE_MS;
}

function paidFields(session: Stripe.Checkout.Session): PaidFields {
  const intent = session.payment_intent;
  return {
    email: session.customer_details?.email ?? null,
    name: session.customer_details?.name ?? null,
    phone: session.customer_details?.phone ?? null,
    stripePaymentIntentId:
      typeof intent === "string" ? intent : (intent?.id ?? null),
    shippingAddress: addressFromStripe(
      session.collected_information?.shipping_details,
    ),
  };
}

export async function handleCheckoutEvent(
  event: Stripe.Event,
  deps: WebhookDeps,
): Promise<void> {
  if (!event.type.startsWith("checkout.session.")) return;
  const session = event.data.object as Stripe.Checkout.Session;
  const step = transitionFor(event.type, session.payment_status);
  if (!step) return;
  const orderId = session.metadata?.orderId;
  const order = orderId ? await deps.getOrder(orderId) : null;
  if (!order) {
    deps.log(`stripe: ${event.type} for an unknown order`);
    return;
  }

  let shippingFields: PaidShippingFields | null = null;
  if (step.to === "paid" || step.to === "awaiting_payment") {
    const charged = paidShipping(order, session);
    if (!charged.ok) {
      deps.log(
        `stripe: amount mismatch on order ${order.id} (${charged.reason})`,
      );
      return;
    }
    shippingFields = charged.fields;
    if (shippingFields?.shippingIssue)
      deps.log(
        `stripe: order ${order.id} paid with unquoted shipping (${shippingFields.shippingCentavos} centavos); flagged for staff`,
      );
  }

  const fields =
    event.type === "checkout.session.completed"
      ? { ...paidFields(session), ...shippingFields }
      : {};
  const changed = await deps.transition(order.id, step.from, step.to, {
    ...fields,
    ...(step.to === "paid" ? { paidAt: new Date() } : {}),
  });

  if (step.to !== "paid") return;
  if (!changed && order.status !== "paid") {
    // The order page and the webhook can confirm the same payment at once;
    // the one that lost the update finds it paid, and the winner sends the
    // emails.
    const now = await deps.getOrder(order.id);
    if (now?.status === "paid") return;
    deps.log(
      `stripe: ${event.type} paid a session for order ${order.id} in status ${order.status}; not applied`,
    );
    return;
  }
  // A retried delivery after a failed email still finishes the job.
  const retry = !changed && order.status === "paid" && !order.notifiedAt;
  if (retry && emailMayBeInFlight(order, deps.now?.() ?? new Date())) {
    // Just paid by the order page, which may still be sending the emails:
    // sending now could duplicate them. Failing makes Stripe redeliver in a
    // few minutes, when the email is either out or really needs the retry.
    throw new Error(
      `orders: ${order.id} was just paid; its emails may still be sending`,
    );
  }
  if (changed || retry) {
    const fresh = (await deps.getOrder(order.id)) ?? order;
    await deps.onPaid(fresh);
  }
}
