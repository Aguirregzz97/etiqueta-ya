// Shipping orders reach "Enviado" from Estafeta's scans of their Envia
// guía, never with one click; by hand only from ⋯ with a reason (and a
// note for "Otro"). Pure: the server, the board and the order page share
// the rule.
import type { Fulfillment } from "@/lib/shipping/delivery";
import type { Stage } from "./stages";

/**
 * Whether moving an order to `to` takes ⋯ and a reason: "Enviado" for
 * every shipping order (with a guía Estafeta moves it; without one it
 * hasn't shipped), and "Entregado" when Estafeta tracks it. A shipping
 * order sent by hand outside Envia is delivered with the normal button.
 */
export function needsReason(
  to: Stage,
  order: { fulfillment: Fulfillment; tracked: boolean },
): boolean {
  if (order.fulfillment !== "shipping") return false;
  if (to === "ready") return true;
  return to === "delivered" && order.tracked;
}

export const MANUAL_REASONS = [
  "other_carrier",
  "in_person",
  "no_scan",
  "other",
] as const;
export type ManualReason = (typeof MANUAL_REASONS)[number];

export const MANUAL_REASON_TEXT: Record<ManualReason, string> = {
  other_carrier: "Lo enviamos por otra paquetería",
  in_person: "Lo entregamos en persona",
  no_scan: "La paquetería no escaneó el paquete",
  other: "Otro",
};

/**
 * Reasons that come with a carrier and guía for the customer's email
 * ("Enviado" by another carrier, or Estafeta's own guía it didn't scan);
 * the others (in person, "Otro") name no carrier.
 */
export const SHIPS_WITH_GUIA: readonly ManualReason[] = [
  "other_carrier",
  "no_scan",
];

/** What the event stores: the reason, and the note after it. */
export function manualNoteText(reason: ManualReason, note?: string): string {
  const extra = note?.trim();
  if (reason === "other") return extra || MANUAL_REASON_TEXT.other;
  return extra
    ? `${MANUAL_REASON_TEXT[reason]}: ${extra}`
    : MANUAL_REASON_TEXT[reason];
}
