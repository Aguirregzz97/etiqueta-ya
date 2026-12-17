"use server";

// Staff-only order actions. Each one re-checks the role; the client only
// sends ids and the stage it saw.
import { revalidatePath } from "next/cache";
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
import { afterAdvance } from "./after-advance";
import { getOrder } from "./server";
import { invoicesOfOrder } from "@/lib/invoicing/server";
import { listShipments } from "@/lib/shipping/shipments";
import {
  MANUAL_REASONS,
  SHIPS_WITH_GUIA,
  manualNoteText,
  needsReason,
} from "./manual-move";
import { sendShopEmail, sendStageEmail } from "./notify";
import type { Shipment } from "@/lib/shipping/delivery";
import { STAGES, canRefund, nextStage, undoTarget, type Stage } from "./stages";

/**
 * Longer than the undo toast can stay up (TOAST_MAX_MS, 12 s, in
 * stage-toast.tsx); lower one only with the other. Undoing a delivery
 * whose invoice exists is refused anyway ("invoiced").
 */
const INVOICE_AFTER_UNDO_MS = 15_000;

export type AdminActionResult =
  | { ok: true }
  | {
      ok: false;
      reason: "stale" | "email" | "invalid" | "automatic" | "invoiced";
    };

const moveInput = z.object({ orderId: z.uuid(), expected: z.enum(STAGES) });

/** A shipping order with a live Envia guía: Estafeta's scans move it. */
async function trackedByEstafeta(orderId: string): Promise<boolean> {
  // The same rule as the order page and the board: a live guía with a number.
  return (await listShipments(orderId)).some(
    (s) => s.status === "created" && Boolean(s.trackingNumber),
  );
}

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
  /** The reason staff move by hand an order Estafeta tracks. */
  manualNote?: string,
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
  // A delivery whose own invoice is stamped (or stamping) can't be undone
  // here, whatever a toast still offers: cancel the invoice first.
  if (kind === "undo" && expected === "delivered") {
    const { own } = await invoicesOfOrder(orderId);
    if (own.some((i) => i.status === "valid" || i.status === "creating"))
      return { ok: false, reason: "invoiced" };
  }
  // Shipping orders reach Enviado (and, with a guía, Entregado) from
  // Estafeta's scans; by hand only from ⋯ with a reason (`needsReason`).
  if (kind === "advance" && !manualNote) {
    const order = await getOrder(orderId);
    if (
      order &&
      needsReason(to, {
        fulfillment: order.fulfillment,
        tracked:
          order.fulfillment === "shipping" &&
          (await trackedByEstafeta(orderId)),
      })
    )
      return { ok: false, reason: "automatic" };
  }

  const eventId = await moveStage({
    orderId,
    from: expected,
    to,
    // A redo takes back a step back: in the history it's one more "Regresó a".
    kind: kind === "redo" ? "undo" : kind,
    byUserId: staff.userId,
    shipment,
    note: manualNote ?? null,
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
  const sent = await afterAdvance({
    orderId,
    eventId,
    to,
    origin: await siteOrigin(),
    byUserId: staff.userId,
    invoiceAfterMs: INVOICE_AFTER_UNDO_MS,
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

const manualInput = z.object({
  reason: z.enum(MANUAL_REASONS),
  note: z.string().trim().max(200).optional(),
});

/**
 * ⋯ → "Marcar como enviado/entregado manualmente…": the next step of an
 * order Estafeta tracks, with the reason (stored on the event). "Otro"
 * needs a note.
 */
export async function advanceOrderManually(
  orderId: unknown,
  expected: unknown,
  manual: unknown,
  shipment?: unknown,
): Promise<AdminActionResult> {
  const parsed = manualInput.safeParse(manual);
  const ship = shipmentInput.safeParse(shipment);
  if (!parsed.success || !ship.success) return { ok: false, reason: "invalid" };
  const { reason, note } = parsed.data;
  if (reason === "other" && !note) return { ok: false, reason: "invalid" };
  return move(
    orderId,
    expected,
    "advance",
    // A carrier and guía only where there is one (never "Estafeta" for in
    // person).
    SHIPS_WITH_GUIA.includes(reason) ? ship.data : undefined,
    manualNoteText(reason, note),
  );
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
