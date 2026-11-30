import { describe, expect, it } from "vitest";
import { QUANTITY_STEPS } from "./options";
import { QUANTITY_DISCOUNTS, calculatePrice } from "./pricing";

const base = {
  material: "coated-matte",
  finish: "laminated",
  widthIn: 3,
  heightIn: 2,
  quantity: 500,
} as const;

describe("calculatePrice", () => {
  it("matches the worked example in the spec", () => {
    expect(calculatePrice(base)).toEqual({
      unitPrice: 1.22,
      subtotal: 378,
      setupFee: 150,
      iva: 84.48,
      total: 612.48,
    });
  });

  it("charges less without lamination", () => {
    expect(calculatePrice({ ...base, finish: "unlaminated" }).total).toBe(
      487.2,
    );
  });

  it("applies no discount at 100 pieces", () => {
    expect(calculatePrice({ ...base, quantity: 100 }).total).toBe(271.44);
  });

  it("prices metallic BOPP above couché mate", () => {
    const metallic = calculatePrice({ ...base, material: "bopp-metallic" });
    expect(metallic.total).toBeGreaterThan(calculatePrice(base).total);
  });

  it("defines a discount for every quantity step", () => {
    for (const q of QUANTITY_STEPS) {
      expect(QUANTITY_DISCOUNTS[q]).toBeGreaterThanOrEqual(0);
    }
  });
});
