import "server-only";
// What follows an order moving forward, whoever moved it (staff or
// Estafeta's tracking): the customer's email, and on delivery the
// customer's own invoice if they asked for one (the rest wait for the
// month's global).
import { after } from "next/server";
import { issueOrderInvoice } from "@/lib/invoicing/issue";
import { sendStageEmail } from "./notify";
import { getOrder } from "./server";
import type { Stage } from "./stages";

/**
 * Sends the stage's email (true when it went out) and schedules the
 * invoice on delivery. `invoiceAfterMs` waits out an undo (staff's toast);
 * the invoice is skipped if the order is no longer delivered by then. A
 * failure shows on the order page to retry.
 */
export async function afterAdvance(input: {
  orderId: string;
  eventId: string;
  to: Stage;
  origin: string;
  byUserId: string | null;
  invoiceAfterMs: number;
  /** Already after the response (a webhook's `after`): stamp right here. */
  inline?: boolean;
}): Promise<boolean> {
  const sent = await sendStageEmail(input.eventId, input.origin);
  if (input.to !== "delivered") return sent;
  const invoice = async () => {
    if (input.invoiceAfterMs > 0)
      await new Promise((r) => setTimeout(r, input.invoiceAfterMs));
    const order = await getOrder(input.orderId);
    if (!order?.billing || order.stage !== "delivered") return;
    const result = await issueOrderInvoice(input.orderId, {
      byUserId: input.byUserId,
      origin: input.origin,
    });
    if (!result.ok)
      console.error(
        `invoicing: order ${input.orderId} not invoiced:`,
        result.message,
      );
  };
  if (input.inline) await invoice();
  else after(invoice);
  return sent;
}
