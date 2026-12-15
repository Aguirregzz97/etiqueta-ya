// What the admin status card shows: one row per main stage, built from the
// order's events. Pure, so it is unit-tested without a database.
import type { Fulfillment } from "@/lib/shipping/delivery";
import {
  MAIN_STAGES,
  sendsEmail,
  stageLabel,
  type EventKind,
  type Stage,
} from "./stages";

/** The event fields the timeline needs (a subset of OrderEventRecord). */
export interface TimelineEvent {
  id: string;
  kind: EventKind;
  stage: Stage;
  fromStage: Stage | null;
  byName: string | null;
  /** "estafeta" when Envia's tracking moved it. */
  source?: string | null;
  /** Why staff moved by hand an order Estafeta tracks. */
  note?: string | null;
  emailSentAt: Date | null;
  emailError: string | null;
  createdAt: Date;
}

export type EmailState =
  | { kind: "sent" }
  | { kind: "failed"; error: string | null; resendEventId: string | null }
  | { kind: "none" };

export interface TimelineStep {
  stage: Stage;
  label: string;
  state: "done" | "current" | "todo";
  /** When and by whom the order last arrived at this stage (undo included). */
  at: Date | null;
  by: string | null;
  /** The reason of a move by hand on an order Estafeta tracks. */
  note: string | null;
  email: EmailState;
}

/** The stage a refunded order was refunded from (latest refund event). */
export function refundedFrom(events: TimelineEvent[]): Stage | null {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].kind === "refund") return events[i].fromStage;
  }
  return null;
}

/**
 * One step per main stage. A refunded order shows the path up to the stage
 * it was refunded from. Each step's email state comes from the last email
 * sent for that stage; only the paid event, or an advance that is the
 * order's latest event, offers a resend (same rule as isResendableEvent).
 */
export function buildTimeline(
  stage: Stage,
  events: TimelineEvent[],
  fulfillment: Fulfillment = "pickup",
): TimelineStep[] {
  const reached = stage === "refunded" ? refundedFrom(events) : stage;
  const reachedIndex = reached
    ? (MAIN_STAGES as readonly Stage[]).indexOf(reached)
    : 0;
  const latest = events.at(-1);

  return MAIN_STAGES.map((s, i) => {
    const state: TimelineStep["state"] =
      i < reachedIndex ||
      (i === reachedIndex && (stage === "refunded" || stage === "delivered"))
        ? "done"
        : i === reachedIndex
          ? "current"
          : "todo";
    if (state === "todo") {
      return {
        stage: s,
        label: stageLabel(s, fulfillment),
        state,
        at: null,
        by: null,
        note: null,
        email: { kind: "none" },
      };
    }
    // The last time the order arrived at this stage (by any move, undo
    // included), and the last email sent for it (paid/advance only).
    let arrival: TimelineEvent | undefined;
    let emailed: TimelineEvent | undefined;
    for (let j = events.length - 1; j >= 0 && !(arrival && emailed); j--) {
      const e = events[j];
      if (e.stage !== s) continue;
      arrival ??= e;
      if (sendsEmail(e.kind)) emailed ??= e;
    }
    const email: EmailState = !emailed
      ? { kind: "none" }
      : emailed.emailSentAt
        ? { kind: "sent" }
        : {
            kind: "failed",
            error: emailed.emailError,
            resendEventId:
              emailed.kind === "paid" || emailed.id === latest?.id
                ? emailed.id
                : null,
          };
    return {
      stage: s,
      label: stageLabel(s, fulfillment),
      state,
      at: arrival?.createdAt ?? null,
      by: arrival
        ? arrival.source === "estafeta"
          ? "Estafeta (automático)"
          : (arrival.byName ?? "Sistema")
        : null,
      note: arrival?.note ?? null,
      email,
    };
  });
}
