import { describe, expect, it } from "vitest";
import { invoiceRequestOpen } from "./period";

describe("invoiceRequestOpen", () => {
  const now = new Date("2026-12-14T18:00:00Z");

  it("is open before delivery and during the delivery month", () => {
    expect(invoiceRequestOpen(null, now)).toBe(true);
    expect(invoiceRequestOpen(new Date("2026-12-01T07:00:00Z"), now)).toBe(
      true,
    );
  });

  it("closes once the delivery month is over, in Monterrey time", () => {
    expect(invoiceRequestOpen(new Date("2026-11-30T18:00:00Z"), now)).toBe(
      false,
    );
    // 03:00 UTC on 1 Dec is still 30 Nov in Monterrey.
    expect(
      invoiceRequestOpen(
        new Date("2026-12-01T03:00:00Z"),
        new Date("2026-12-01T07:00:00Z"),
      ),
    ).toBe(false);
  });
});
