import "server-only";
import { stripeTestMode } from "@/lib/stripe/server";
import { renderShopEmail } from "./email";
import { renderCustomerEmail } from "./customer-email";
import { signOrderToken } from "./order-token";
import {
  getEvent,
  getPaidEvent,
  markEventEmailed,
  recordEventEmailError,
} from "./events";
import { sendEmail } from "./mail";
import { getOrder, markNotified } from "./server";
import { sendsEmail } from "./stages";
import type { OrderRecord } from "./types";

/** Sends the new-order email to the shop; false (and logged) on any failure. */
export async function sendShopEmail(
  paid: OrderRecord,
  origin: string,
): Promise<boolean> {
  const to = process.env.ORDER_NOTIFY_EMAIL;
  if (!process.env.RESEND_API_KEY || !to) {
    console.error(
      "orders: RESEND_API_KEY or ORDER_NOTIFY_EMAIL missing; shop email not sent",
    );
    return false;
  }
  const { subject, html, text } = renderShopEmail(paid, {
    origin,
    stripeTestMode: stripeTestMode(),
  });
  const sent = await sendEmail({ to, subject, html, text });
  if (!sent.ok) {
    console.error("orders: shop email failed:", sent.error);
    return false;
  }
  // Sent: never report failure from here on, or the webhook's retry would
  // send the email again.
  try {
    await markNotified(paid.id);
  } catch (error) {
    console.error("orders: shop email sent but not marked notified:", error);
  }
  return true;
}

/**
 * Sends the customer email for a paid/advance event once. True when it was
 * sent now or already; false (error stored on the event) otherwise.
 */
export async function sendStageEmail(
  eventId: string,
  origin: string,
): Promise<boolean> {
  const event = await getEvent(eventId);
  if (!event || !sendsEmail(event.kind) || event.stage === "refunded") {
    return false;
  }
  if (event.emailSentAt) return true;
  const order = await getOrder(event.orderId);
  if (!order) return false;
  if (!order.email) {
    await recordEventEmailError(event.id, "Sin correo del cliente");
    return false;
  }
  const secret = process.env.BETTER_AUTH_SECRET;
  const { subject, html, text } = renderCustomerEmail(order, event.stage, {
    origin,
    token: secret ? signOrderToken(order.id, secret) : null,
  });
  const sent = await sendEmail({ to: order.email, subject, html, text });
  if (!sent.ok) {
    console.error(`orders: customer email failed for ${order.id}:`, sent.error);
    await recordEventEmailError(event.id, sent.error);
    return false;
  }
  try {
    await markEventEmailed(event.id);
  } catch (error) {
    console.error("orders: customer email sent but not marked:", error);
  }
  return true;
}

/** The confirmation after payment, unless it already went out. */
export async function sendPaidConfirmation(
  orderId: string,
  origin: string,
): Promise<boolean> {
  const paidEvent = await getPaidEvent(orderId);
  if (!paidEvent) return false;
  if (paidEvent.emailSentAt) return true;
  return sendStageEmail(paidEvent.id, origin);
}
