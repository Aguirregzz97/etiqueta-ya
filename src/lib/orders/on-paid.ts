// What happens once an order is paid. Pure orchestration; the webhook route
// passes in the real operations.
import type { OrderRecord } from "./types";

export interface PaidEffects {
  removeCartLines(order: OrderRecord): Promise<void>;
  ensurePaidEvent(orderId: string): Promise<void>;
  /** False when it could not be sent. */
  sendShopEmail(order: OrderRecord): Promise<boolean>;
  sendConfirmation(orderId: string): Promise<boolean>;
  log(message: string, error?: unknown): void;
}

/**
 * Throws only when the shop email fails, so Stripe redelivers the event and
 * the webhook's "paid but not notified" branch retries. The customer
 * confirmation is best effort: staff can resend it from the panel.
 */
export async function runPaidEffects(
  order: OrderRecord,
  fx: PaidEffects,
): Promise<void> {
  await fx.removeCartLines(order);
  await fx.ensurePaidEvent(order.id);
  if (!order.notifiedAt && !(await fx.sendShopEmail(order))) {
    throw new Error("orders: shop email not sent");
  }
  try {
    await fx.sendConfirmation(order.id);
  } catch (error) {
    fx.log(`orders: confirmation email failed for ${order.id}`, error);
  }
}
