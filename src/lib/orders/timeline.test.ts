import { describe, expect, it } from "vitest";
import { buildTimeline, refundedFrom, type TimelineEvent } from "./timeline";

let n = 0;
function ev(
  kind: TimelineEvent["kind"],
  stage: TimelineEvent["stage"],
  extra: Partial<TimelineEvent> = {},
): TimelineEvent {
  n += 1;
  return {
    id: `e${n}`,
    kind,
    stage,
    fromStage: null,
    byName: kind === "paid" ? null : "Luis",
    emailSentAt: new Date(),
    emailError: null,
    createdAt: new Date(2026, 11, 3, 10, n),
    ...extra,
  };
}

describe("buildTimeline", () => {
  it("marks done, current and upcoming steps", () => {
    const events = [ev("paid", "new"), ev("advance", "in_production")];
    const steps = buildTimeline("in_production", events);
    expect(steps.map((s) => s.state)).toEqual([
      "done",
      "current",
      "todo",
      "todo",
    ]);
    expect(steps[0]).toMatchObject({ by: "Sistema", email: { kind: "sent" } });
    expect(steps[1]).toMatchObject({ by: "Luis", label: "En producción" });
    expect(steps[2]).toMatchObject({ at: null, email: { kind: "none" } });
  });

  it("uses the latest arrival after an undo and re-advance", () => {
    const first = ev("advance", "in_production", { emailSentAt: null });
    const again = ev("advance", "in_production");
    const events = [
      ev("paid", "new"),
      first,
      ev("undo", "new", { fromStage: "in_production" }),
      again,
    ];
    const steps = buildTimeline("in_production", events);
    expect(steps[1].at).toEqual(again.createdAt);
    expect(steps[1].email).toEqual({ kind: "sent" });
  });

  it("credits an undo to whoever made it", () => {
    const undo = ev("undo", "new", {
      fromStage: "in_production",
      byName: "Ana",
      emailSentAt: null,
    });
    const steps = buildTimeline("new", [
      ev("paid", "new"),
      ev("advance", "in_production"),
      undo,
    ]);
    expect(steps[0]).toMatchObject({ at: undo.createdAt, by: "Ana" });
    // The confirmation email still counts as sent.
    expect(steps[0].email).toEqual({ kind: "sent" });
  });

  it("offers a resend only for the paid event or the latest advance", () => {
    const failedAdvance = ev("advance", "in_production", {
      emailSentAt: null,
      emailError: "boom",
    });
    const latest = buildTimeline("in_production", [
      ev("paid", "new"),
      failedAdvance,
    ]);
    expect(latest[1].email).toEqual({
      kind: "failed",
      error: "boom",
      resendEventId: failedAdvance.id,
    });

    const failedPaid = ev("paid", "new", { emailSentAt: null });
    const stillPaid = buildTimeline("in_production", [
      failedPaid,
      ev("advance", "in_production"),
    ]);
    expect(stillPaid[0].email).toMatchObject({
      resendEventId: failedPaid.id,
    });
  });

  it("does not offer a superseded advance email", () => {
    const failed = ev("advance", "ready", { emailSentAt: null });
    const steps = buildTimeline("in_production", [
      ev("paid", "new"),
      ev("advance", "in_production"),
      failed,
      ev("undo", "in_production", { fromStage: "ready" }),
    ]);
    // "ready" is upcoming again, and no step offers the old email.
    expect(steps[2].state).toBe("todo");
    expect(
      steps.some(
        (s) => s.email.kind === "failed" && s.email.resendEventId === failed.id,
      ),
    ).toBe(false);
  });

  it("marks every step done once delivered", () => {
    const steps = buildTimeline("delivered", [
      ev("paid", "new"),
      ev("advance", "in_production"),
      ev("advance", "ready"),
      ev("advance", "delivered"),
    ]);
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });

  it("shows a refunded order's path up to where it was refunded", () => {
    const events = [
      ev("paid", "new"),
      ev("advance", "in_production"),
      ev("refund", "refunded", { fromStage: "in_production" }),
    ];
    expect(refundedFrom(events)).toBe("in_production");
    expect(buildTimeline("refunded", events).map((s) => s.state)).toEqual([
      "done",
      "done",
      "todo",
      "todo",
    ]);
  });
});
