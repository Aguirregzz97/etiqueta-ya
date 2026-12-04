import { describe, expect, it } from "vitest";
import { listPriceMxn, round2, saleUsd } from "./list-price";

describe("list prices", () => {
  it("adds the 8% agent commission as a share of the price", () => {
    expect(saleUsd(92, { utilidad: 0, comision: 0.08 })).toBeCloseTo(100, 9);
  });
  it("adds utilidad too", () => {
    expect(saleUsd(58, { utilidad: 0.34, comision: 0.08 })).toBeCloseTo(100, 9);
  });
  it("converts with the FX buffer and adds IVA", () => {
    // 92 → 100 USD → × 20 × 1.02 = 2040 MXN → × 1.16 = 2366.40
    expect(listPriceMxn(92, 20, { utilidad: 0, comision: 0.08 })).toBe(2366.4);
  });
  it("rounds to centavos", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.344)).toBe(2.34);
  });
});
