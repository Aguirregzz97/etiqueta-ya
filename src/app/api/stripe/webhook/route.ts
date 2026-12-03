// Stripe → us. The signature proves the event came from Stripe; the handler
// decides what it means for the order.
import { handleCheckoutEvent, verifyStripeEvent } from "@/lib/orders/webhook";
import { sendShopEmail } from "@/lib/orders/notify";
import {
  getOrder,
  removeOrderedCartLines,
  transitionOrder,
} from "@/lib/orders/server";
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

  const origin = new URL(request.url).origin;
  try {
    await handleCheckoutEvent(event, {
      getOrder,
      transition: transitionOrder,
      onPaid: async (paid) => {
        await removeOrderedCartLines(paid);
        // A 500 makes Stripe redeliver; the handler's "paid but not notified"
        // branch then retries the email.
        if (!paid.notifiedAt && !(await sendShopEmail(paid, origin))) {
          throw new Error("orders: shop email not sent");
        }
      },
      log: (message) => console.error(message),
    });
    return new Response(null, { status: 200 });
  } catch (error) {
    // Stripe retries on non-2xx.
    console.error("stripe: webhook failed:", error);
    return new Response(null, { status: 500 });
  }
}
