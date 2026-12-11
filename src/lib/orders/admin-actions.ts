"use server";

// Staff-only order actions. Each one re-checks the role; the client only
// sends ids and the stage it saw.
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { siteOrigin } from "@/lib/stripe/server";
import {
  isResendableEvent,
  latestRefundFrom,
  moveStage,
  markEventEmailed,
  refundEmailSent,
} from "./events";
import { issueOrderInvoice } from "@/lib/invoicing/issue";
import { sendShopEmail, sendStageEmail } from "./notify";
import { getOrder } from "./server";
import type { Shipment } from "@/lib/shipping/delivery";
import { STAGES, canRefund, nextStage, undoTarget, type Stage } from "./stages";

/** A bit longer than the undo toast (10 s, stage-toast.tsx). */
const INVOICE_AFTER_UNDO_MS = 15_000;

export type AdminActionResult =
  { ok: true } | { ok: false; reason: "stale" | "email" | "invalid" };

const moveInput = z.object({ orderId: z.uuid(), expected: z.enum(STAGES) });

function revalidate(orderId: string) {
  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/${orderId}`);
  // The admin layout's invoicing warning counts delivered orders.
  revalidatePath("/admin", "layout");
}

async function move(
  orderIdRaw: unknown,
  expectedRaw: unknown,
  kind: "advance" | "undo" | "redo" | "refund",
  shipment?: Shipment,
): Promise<AdminActionResult> {
  const staff = await requireStaff();
  const parsed = moveInput.safeParse({
    orderId: orderIdRaw,
    expected: expectedRaw,
  });
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { orderId, expected } = parsed.data;

  let to: Stage | null;
  if (kind === "advance" || kind === "redo") to = nextStage(expected);
  else if (kind === "refund") to = canRefund(expected) ? "refunded" : null;
  else
    to = undoTarget(
      expected,
      expected === "refunded" ? await latestRefundFrom(orderId) : null,
    );
  if (!to) return { ok: false, reason: "invalid" };

  const eventId = await moveStage({
    orderId,
    from: expected,
    to,
    // A redo takes back a step back: in the history it's one more "Regresó a".
    kind: kind === "redo" ? "undo" : kind,
    byUserId: staff.userId,
    shipment,
  });
  revalidate(orderId);
  if (!eventId) return { ok: false, reason: "stale" };
  // Advances and refunds email the customer; undos don't. A refund marked
  // again (after a "Quitar reembolso") doesn't email a second time.
  if (kind !== "advance" && kind !== "refund") return { ok: true };
  if (kind === "refund" && (await refundEmailSent(orderId, eventId))) {
    // The customer already has it: record this one as covered. The refund
    // itself is saved, so a failed write here mustn't show as an error.
    try {
      await markEventEmailed(eventId);
    } catch (error) {
      console.error("orders: repeated refund not marked emailed:", error);
    }
    return { ok: true };
  }
  const origin = await siteOrigin();
  const sent = await sendStageEmail(eventId, origin);
  // Delivered: the customer's own invoice, if they asked for one (the
  // rest wait for the month's global). Only once the undo toast is gone,
  // and only if it's still delivered: an undone click stamps nothing. A
  // failure shows on the order page to retry.
  if (to === "delivered")
    after(async () => {
      await new Promise((r) => setTimeout(r, INVOICE_AFTER_UNDO_MS));
      const order = await getOrder(orderId);
      if (!order?.billing || order.stage !== "delivered") return;
      const result = await issueOrderInvoice(orderId, {
        byUserId: staff.userId,
        origin,
      });
      if (!result.ok)
        console.error(
          `invoicing: order ${orderId} not invoiced:`,
          result.message,
        );
    });
  return sent ? { ok: true } : { ok: false, reason: "email" };
}

const shipmentInput = z
  .object({
    carrier: z.string().trim().max(60).optional(),
    trackingNumber: z.string().trim().max(80).optional(),
  })
  .optional();

/** `shipment`: carrier and tracking when a shipping order becomes "Enviado". */
export async function advanceOrder(
  orderId: unknown,
  expected: unknown,
  shipment?: unknown,
): Promise<AdminActionResult> {
  const parsed = shipmentInput.safeParse(shipment);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  return move(orderId, expected, "advance", parsed.data);
}

export async function undoOrder(orderId: unknown, expected: unknown) {
  return move(orderId, expected, "undo");
}

/** Forward one step with no customer email: undoes moving a card back. */
export async function redoOrder(orderId: unknown, expected: unknown) {
  return move(orderId, expected, "redo");
}

export async function refundOrder(orderId: unknown, expected: unknown) {
  return move(orderId, expected, "refund");
}

export async function resendCustomerEmail(
  eventId: unknown,
): Promise<AdminActionResult> {
  await requireStaff();
  const parsed = z.uuid().safeParse(eventId);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  if (!(await isResendableEvent(parsed.data))) {
    return { ok: false, reason: "invalid" };
  }
  const sent = await sendStageEmail(parsed.data, await siteOrigin());
  revalidatePath("/admin/pedidos", "layout");
  return sent ? { ok: true } : { ok: false, reason: "email" };
}

export async function resendShopEmail(
  orderId: unknown,
): Promise<AdminActionResult> {
  await requireStaff();
  const parsed = z.uuid().safeParse(orderId);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const found = await getOrder(parsed.data);
  if (!found || found.status !== "paid")
    return { ok: false, reason: "invalid" };
  if (found.notifiedAt) return { ok: true };
  const sent = await sendShopEmail(found, await siteOrigin());
  revalidate(found.id);
  return sent ? { ok: true } : { ok: false, reason: "email" };
}
