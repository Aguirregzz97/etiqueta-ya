import { describe, expect, it } from "vitest";
import { FINISHES, MATERIALS, QUANTITY_STEPS } from "./options";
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

  it("breakdown lines always add up to the total", () => {
    const sizes = [
      [1, 1],
      [2.5, 1.75],
      [3.3, 2.2],
      [4, 6],
      [11.9, 0.7],
    ] as const;
    for (const material of MATERIALS) {
      for (const finish of FINISHES) {
        for (const quantity of QUANTITY_STEPS) {
          for (const [widthIn, heightIn] of sizes) {
            const p = calculatePrice({
              material: material.id,
              finish: finish.id,
              widthIn,
              heightIn,
              quantity,
            });
            const cents =
              Math.round(p.subtotal * 100) +
              Math.round(p.setupFee * 100) +
              Math.round(p.iva * 100);
            expect(
              cents,
              JSON.stringify({ material, finish, quantity, widthIn, heightIn }),
            ).toBe(Math.round(p.total * 100));
          }
        }
      }
    }
  });

  it("defines a discount for every quantity step", () => {
    for (const q of QUANTITY_STEPS) {
      expect(QUANTITY_DISCOUNTS[q]).toBeGreaterThanOrEqual(0);
    }
  });
});
