import "server-only";
import { printFacts, type PrintFacts } from "@/lib/print/facts";
import { getSettingsStrict } from "@/lib/settings/server";
import { stripeTestMode } from "@/lib/stripe/server";
import { parseEmailList } from "./email-list";
import { CONTACT } from "@/lib/site";
import { renderShopEmail } from "./email";
import { customerTrackingUrl } from "@/lib/shipping/shipments";
import { renderCustomerEmail } from "./customer-email";
import { signOrderToken } from "./order-token";
import {
  getEvent,
  getPaidEvent,
  markEventEmailed,
  recordEventEmailError,
} from "./events";
import { sendEmail } from "./mail";
import {
  getLineThumbSizes,
  getOrder,
  getPaidLines,
  markNotified,
} from "./server";
import { sendsEmail } from "./stages";
import type { Thumbs } from "./email-parts";
import type { OrderRecord } from "./types";

/**
 * Who gets the new-order email: the list in /admin/ajustes → Avisos, else
 * ORDER_NOTIFY_EMAIL (one address or several separated by commas). Throws
 * when the settings can't be read: guessing could mail the wrong people.
 */
export async function shopRecipients(): Promise<string[]> {
  const { avisos } = (await getSettingsStrict()).settings;
  if (avisos.notifyEmails.length > 0) return avisos.notifyEmails;
  return parseEmailList(process.env.ORDER_NOTIFY_EMAIL);
}

/**
 * What the shop email needs beyond the order: the link token (for the
 * design thumbnails) and each custom line's print facts, from the line's
 * frozen config and print spec. Never throws: without facts the email still
 * lists every line and staff use the panel.
 */
export async function shopEmailExtras(order: OrderRecord): Promise<{
  token: string | null;
  facts: Record<number, PrintFacts | null>;
  thumbs: Thumbs;
}> {
  const secret = process.env.BETTER_AUTH_SECRET;
  const token = secret ? signOrderToken(order.id, secret) : null;
  const thumbs = await lineThumbs(order.id);
  try {
    // Strict: facts from default settings could show the wrong sheets.
    const [{ settings }, lines] = await Promise.all([
      getSettingsStrict(),
      getPaidLines(order.id),
    ]);
    const byCartLine = new Map(lines.map((l) => [l.cartLineId, l]));
    const facts: Record<number, PrintFacts | null> = {};
    for (const line of order.lines) {
      const stored = byCartLine.get(line.cartLineId);
      facts[line.position] = stored
        ? printFacts(
            {
              orderId: order.id,
              position: line.position,
              kind: line.kind,
              config: stored.config,
              printSpec: stored.printSpec,
              quantity: line.quantity,
            },
            settings,
          )
        : null;
    }
    return { token, facts, thumbs };
  } catch (error) {
    console.error("orders: print facts for the shop email failed:", error);
    return { token, facts: {}, thumbs };
  }
}

/** Lines with a design thumbnail; none (no images) if it can't be read. */
export async function lineThumbs(orderId: string): Promise<Thumbs> {
  try {
    return await getLineThumbSizes(orderId);
  } catch (error) {
    console.error("orders: thumbnails for the email failed:", error);
    return {};
  }
}

/** Sends the new-order email to the shop; false (and logged) on any failure. */
export async function sendShopEmail(
  paid: OrderRecord,
  origin: string,
): Promise<boolean> {
  let to: string[];
  try {
    to = await shopRecipients();
  } catch (error) {
    // false: the webhook answers 500 and Stripe retries later.
    console.error("orders: shop email not sent, settings unreadable:", error);
    return false;
  }
  if (!process.env.RESEND_API_KEY || to.length === 0) {
    console.error(
      "orders: RESEND_API_KEY or the shop's recipients missing; shop email not sent",
    );
    return false;
  }
  const { subject, html, text } = renderShopEmail(paid, {
    origin,
    stripeTestMode: stripeTestMode(),
    contact: CONTACT,
    ...(await shopEmailExtras(paid)),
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
 * Sends the customer email for a paid/advance/refund event once. True when it was
 * sent now or already; false (error stored on the event) otherwise.
 */
export async function sendStageEmail(
  eventId: string,
  origin: string,
): Promise<boolean> {
  const event = await getEvent(eventId);
  if (!event || !sendsEmail(event.kind)) {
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
    contact: CONTACT,
    thumbs: await lineThumbs(order.id),
    trackUrl: await customerTrackingUrl(order),
  });
  const sent = await sendEmail({
    to: order.email,
    subject,
    html,
    text,
    replyTo: CONTACT.email ?? undefined,
  });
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
