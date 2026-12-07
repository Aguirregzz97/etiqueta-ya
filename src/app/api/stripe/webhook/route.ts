// Stripe → us. The signature proves the event came from Stripe; the handler
// decides what it means for the order.
import { checkoutDeps } from "@/lib/orders/confirm";
import { markStripeWebhookSeen } from "@/lib/orders/server";
import { handleCheckoutEvent, verifyStripeEvent } from "@/lib/orders/webhook";
import { getStripe } from "@/lib/stripe/server";

export async function POST(request: Request): Promise<Response> {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    console.error(
      "stripe: webhook called without STRIPE_SECRET_KEY/STRIPE_WEBHOOK_SECRET",
    );
    return new Response(null, { status: 500 });
  }
  const event = verifyStripeEvent(
    stripe,
    await request.text(),
    request.headers.get("stripe-signature"),
    secret,
  );
  if (!event) return new Response(null, { status: 400 });

  try {
    // Proof the webhook reaches us (the admin warns when a paid order has
    // none). Recorded first, so it counts even when handling then fails;
    // best effort, so it never makes Stripe redeliver an event on its own.
    if (event.type.startsWith("checkout.session.")) {
      const orderId = (event.data.object as { metadata?: { orderId?: string } })
        .metadata?.orderId;
      if (orderId) {
        await markStripeWebhookSeen(orderId).catch((error) =>
          console.error("stripe: could not record the webhook:", error),
        );
      }
    }
    // A 500 (the shop email failing) makes Stripe redeliver; the handler's
    // "paid but not notified" branch then retries the email.
    await handleCheckoutEvent(event, checkoutDeps(new URL(request.url).origin));
    return new Response(null, { status: 200 });
  } catch (error) {
    // Stripe retries on non-2xx.
    console.error("stripe: webhook failed:", error);
    return new Response(null, { status: 500 });
  }
}
