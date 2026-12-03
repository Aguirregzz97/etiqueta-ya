import "server-only";
import { Resend } from "resend";
import { stripeTestMode } from "@/lib/stripe/server";
import { renderShopEmail } from "./email";
import { markNotified } from "./server";
import type { OrderRecord } from "./types";

/** Sends the new-order email to the shop; false (and logged) on any failure. */
export async function sendShopEmail(
  paid: OrderRecord,
  origin: string,
): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ORDER_NOTIFY_EMAIL;
  const from = process.env.ORDER_FROM_EMAIL ?? "onboarding@resend.dev";
  if (!key || !to) {
    console.error(
      "orders: RESEND_API_KEY or ORDER_NOTIFY_EMAIL missing; shop email not sent",
    );
    return false;
  }
  try {
    const { subject, html, text } = renderShopEmail(paid, {
      origin,
      stripeTestMode: stripeTestMode(),
    });
    const { error } = await new Resend(key).emails.send({
      from: `EtiquetaYa <${from}>`,
      to,
      subject,
      html,
      text,
    });
    if (error) {
      console.error("orders: shop email failed:", error.message);
      return false;
    }
    await markNotified(paid.id);
    return true;
  } catch (error) {
    console.error("orders: shop email failed:", error);
    return false;
  }
}
