// Which order status change a Stripe Checkout event means. Pure.
import type { OrderStatus } from "./types";

export interface Transition {
  from: OrderStatus;
  to: OrderStatus;
}

export function transitionFor(
  eventType: string,
  paymentStatus: string | null | undefined,
): Transition | null {
  switch (eventType) {
    case "checkout.session.completed":
      if (paymentStatus === "paid") return { from: "pending", to: "paid" };
      // Delayed payment methods (none enabled): the payment is still to come.
      if (paymentStatus === "unpaid")
        return { from: "pending", to: "awaiting_payment" };
      return null;
    case "checkout.session.async_payment_succeeded":
      return { from: "awaiting_payment", to: "paid" };
    case "checkout.session.async_payment_failed":
      return { from: "awaiting_payment", to: "canceled" };
    case "checkout.session.expired":
      return { from: "pending", to: "canceled" };
    default:
      return null;
  }
}
