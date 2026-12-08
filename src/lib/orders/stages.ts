// Where a paid order is in the shop's work. Pure: shared by server code,
// pages and tests. Payment lives in order.status; this is order.stage.

import type { Fulfillment } from "@/lib/shipping/delivery";

export const STAGES = [
  "new",
  "in_production",
  "ready",
  "delivered",
  "refunded",
] as const;
export type Stage = (typeof STAGES)[number];

/** The normal path, in order. `refunded` sits outside it. */
export const MAIN_STAGES = [
  "new",
  "in_production",
  "ready",
  "delivered",
] as const satisfies readonly Stage[];

export const STAGE_LABEL: Record<Stage, string> = {
  new: "Nuevo",
  in_production: "En producción",
  ready: "Listo para recoger",
  delivered: "Entregado",
  refunded: "Reembolsado",
};

export const EVENT_KINDS = ["paid", "advance", "undo", "refund"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export function isStage(value: unknown): value is Stage {
  return (STAGES as readonly unknown[]).includes(value);
}

function mainIndex(stage: Stage): number {
  return (MAIN_STAGES as readonly Stage[]).indexOf(stage);
}

export function nextStage(stage: Stage): Stage | null {
  const i = mainIndex(stage);
  return i >= 0 && i < MAIN_STAGES.length - 1 ? MAIN_STAGES[i + 1] : null;
}

/** One step back; a refunded order goes back to the stage it was refunded from. */
export function undoTarget(
  stage: Stage,
  refundedFrom: Stage | null,
): Stage | null {
  if (stage === "refunded") {
    return refundedFrom && mainIndex(refundedFrom) >= 0 ? refundedFrom : null;
  }
  const i = mainIndex(stage);
  return i > 0 ? MAIN_STAGES[i - 1] : null;
}

export function canRefund(stage: Stage): boolean {
  return stage !== "refunded";
}

/**
 * Whether this event's customer email is tracked (sent, failed, resend).
 * A refund counts only when this code recorded something for it (sent, or
 * an error): refunds marked before refund emails existed have neither, so
 * they show no email status and can't be resent.
 */
export function emailTracked(event: {
  kind: EventKind;
  emailSentAt: Date | null;
  emailError: string | null;
}): boolean {
  if (!sendsEmail(event.kind)) return false;
  return (
    event.kind !== "refund" ||
    event.emailSentAt !== null ||
    event.emailError !== null
  );
}

/** Whether an event of this kind emails the customer. */
export function sendsEmail(kind: EventKind): boolean {
  return kind === "paid" || kind === "advance" || kind === "refund";
}

/** A stage's name for this order: shipped orders are "Enviado" when ready. */
export function stageLabel(
  stage: Stage,
  fulfillment: Fulfillment = "pickup",
): string {
  return stage === "ready" && fulfillment === "shipping"
    ? "Enviado"
    : STAGE_LABEL[stage];
}

/** The button that moves an order into `next`. */
export function nextActionLabel(
  next: Stage,
  fulfillment: Fulfillment = "pickup",
): string {
  if (next === "in_production") return "Pasar a producción";
  if (next === "ready")
    return fulfillment === "shipping"
      ? "Marcar como enviado"
      : "Marcar como listo";
  if (next === "delivered") return "Marcar como entregado";
  return STAGE_LABEL[next];
}
