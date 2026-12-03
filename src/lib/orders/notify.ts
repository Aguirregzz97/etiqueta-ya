import "server-only";
import { stripeTestMode } from "@/lib/stripe/server";
import { renderShopEmail } from "./email";
import { sendEmail } from "./mail";
import { markNotified } from "./server";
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
