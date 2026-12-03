// Stripe Checkout webhook logic. The route passes in the database operations,
// so this file stays testable without a database.
import type Stripe from "stripe";
import { transitionFor } from "./transitions";
import type { OrderRecord, OrderStatus } from "./types";

export interface PaidFields {
  email: string | null;
  name: string | null;
  phone: string | null;
  stripePaymentIntentId: string | null;
}

export interface WebhookDeps {
  getOrder(id: string): Promise<OrderRecord | null>;
  /** UPDATE … WHERE status = from; false when it was already handled. */
  transition(
    id: string,
    from: OrderStatus,
    to: OrderStatus,
    fields: Partial<PaidFields> & { paidAt?: Date },
  ): Promise<boolean>;
  /** Cart cleanup and the shop email; must be safe to run twice. */
  onPaid(order: OrderRecord): Promise<void>;
  log(message: string): void;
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

function paidFields(session: Stripe.Checkout.Session): PaidFields {
  const intent = session.payment_intent;
  return {
    email: session.customer_details?.email ?? null,
    name: session.customer_details?.name ?? null,
    phone: session.customer_details?.phone ?? null,
    stripePaymentIntentId:
      typeof intent === "string" ? intent : (intent?.id ?? null),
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

  if (step.to === "paid" || step.to === "awaiting_payment") {
    if (
      session.amount_total !== order.totalCentavos ||
      session.currency !== "mxn"
    ) {
      deps.log(
        `stripe: amount mismatch on order ${order.id} (${session.amount_total} ${session.currency} vs ${order.totalCentavos} mxn)`,
      );
      return;
    }
  }

  const fields =
    event.type === "checkout.session.completed" ? paidFields(session) : {};
  const changed = await deps.transition(order.id, step.from, step.to, {
    ...fields,
    ...(step.to === "paid" ? { paidAt: new Date() } : {}),
  });

  if (step.to !== "paid") return;
  if (!changed && order.status !== "paid") {
    deps.log(
      `stripe: ${event.type} paid a session for order ${order.id} in status ${order.status}; not applied`,
    );
    return;
  }
  // A retried delivery after a failed email still finishes the job.
  const retry = !changed && order.status === "paid" && !order.notifiedAt;
  if (changed || retry) {
    const fresh = (await deps.getOrder(order.id)) ?? order;
    await deps.onPaid(fresh);
  }
}
