import { describe, expect, it } from "vitest";
import { addBusinessDays, estimateDayText, estimateOrder } from "./estimate";

describe("addBusinessDays", () => {
  it("skips weekends and federal holidays", () => {
    // Mon 21 Dec 2026 + 3: Tue, Wed, Thu (Fri 25 is Christmas).
    expect(addBusinessDays("2026-12-21", 3)).toBe("2026-12-24");
    // Wed 23 Dec + 3: Thu 24, (Fri 25 holiday, weekend), Mon 28, Tue 29.
    expect(addBusinessDays("2026-12-23", 3)).toBe("2026-12-29");
    // Saturday + 1: Monday.
    expect(addBusinessDays("2026-12-19", 1)).toBe("2026-12-21");
  });
});

describe("estimateOrder", () => {
  // Wed 23 Dec 2026, 20:00 in Monterrey (02:00 UTC the next day).
  const paidAt = new Date("2026-12-24T02:00:00Z");

  it("pickup: ready 3 business days after payment, in Monterrey", () => {
    expect(
      estimateOrder(
        { paidAt, stage: "new", fulfillment: "pickup", shippingDays: null },
        paidAt,
      ),
    ).toEqual({ ready: "2026-12-29", arrives: null, late: false });
  });

  it("is late from the day after the ready date, not on it", () => {
    const order = {
      paidAt,
      stage: "in_production",
      fulfillment: "pickup" as const,
      shippingDays: null,
    };
    // Tue 29 Dec, 23:00 in Monterrey: still that day.
    expect(estimateOrder(order, new Date("2026-12-30T05:00:00Z"))?.late).toBe(
      false,
    );
    // Wed 30 Dec in Monterrey.
    expect(estimateOrder(order, new Date("2026-12-30T18:00:00Z"))?.late).toBe(
      true,
    );
  });

  it("shipping: the carrier's calendar days after it's ready", () => {
    const base = {
      paidAt,
      stage: "in_production",
      fulfillment: "shipping" as const,
    };
    // Tue 29 + 3 days lands on Jan 1 (a holiday): the next business day,
    // Monday Jan 4 (past the weekend).
    expect(estimateOrder({ ...base, shippingDays: 3 }, paidAt)).toEqual({
      ready: "2026-12-29",
      arrives: "2027-01-04",
      late: false,
    });
    expect(estimateOrder({ ...base, shippingDays: 1 }, paidAt)).toMatchObject({
      ready: "2026-12-29",
      arrives: "2026-12-30",
    });
    // No estimate in the quote: 2 business days (Jan 1 is a holiday).
    expect(
      estimateOrder({ ...base, shippingDays: null }, paidAt),
    ).toMatchObject({
      ready: "2026-12-29",
      arrives: "2026-12-31",
    });
  });

  it("stops once ready, shipped, delivered or refunded", () => {
    for (const stage of ["ready", "delivered", "refunded"]) {
      expect(
        estimateOrder({
          paidAt,
          stage,
          fulfillment: "pickup",
          shippingDays: null,
        }),
      ).toBeNull();
    }
  });

  it("reads the day in words", () => {
    expect(estimateDayText("2026-12-29")).toBe("martes 29 de diciembre");
  });
});
