import { describe, expect, it } from "vitest";
import { hasPending, summarizePending } from "./pending";

const rows = [
  { month: "2026-10", hasBilling: false, orders: 4, totalCentavos: 400 },
  { month: "2026-11", hasBilling: false, orders: 3, totalCentavos: 300 },
  { month: "2026-11", hasBilling: true, orders: 1, totalCentavos: 100 },
  { month: "2026-12", hasBilling: false, orders: 2, totalCentavos: 200 },
  { month: "2026-12", hasBilling: true, orders: 1, totalCentavos: 50 },
];

describe("summarizePending", () => {
  it("asks for closed months' globals from the month the app took over", () => {
    const p = summarizePending(rows, {
      globalFrom: "2026-11",
      currentMonth: "2026-12",
    });
    // October is the accountant's; December isn't over.
    expect(p.globals).toEqual([
      { month: "2026-11", orders: 3, totalCentavos: 300 },
    ]);
    expect(p.own).toEqual({
      orders: 2,
      totalCentavos: 150,
      oldestMonth: "2026-11",
    });
    expect(hasPending(p)).toBe(true);
  });

  it("asks for no global while the accountant does them", () => {
    const p = summarizePending(rows, {
      globalFrom: "",
      currentMonth: "2026-12",
    });
    expect(p.globals).toEqual([]);
    expect(
      hasPending(
        summarizePending([], { globalFrom: "", currentMonth: "2026-12" }),
      ),
    ).toBe(false);
  });
});
