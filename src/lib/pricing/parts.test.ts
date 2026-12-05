import { describe, expect, it } from "vitest";
import { partsFromGross, partsFromQuote, sumParts } from "./parts";

const cents = (n: number) => Math.round(n * 100);

describe("price parts", () => {
  it("split a label quote into labels, job charge and IVA", () => {
    const parts = partsFromQuote({
      subtotal: 235.37,
      fixedMxn: 150,
      iva: 37.66,
      total: 273.03,
    });
    expect(parts).toEqual({
      items: 85.37,
      fixed: 150,
      iva: 37.66,
      total: 273.03,
    });
  });

  it("take IVA back out of a Tienda price, adding up exactly", () => {
    for (const total of [990.24, 0.01, 1234.56, 99.99]) {
      const p = partsFromGross(total);
      expect(p.fixed).toBe(0);
      expect(cents(p.items) + cents(p.iva)).toBe(cents(total));
    }
    expect(partsFromGross(990.24).iva).toBe(136.58);
  });

  it("sum lines times their quantity", () => {
    const a = partsFromGross(990.24);
    const b = partsFromQuote({
      subtotal: 235.37,
      fixedMxn: 150,
      iva: 37.66,
      total: 273.03,
    });
    const s = sumParts([
      { parts: a, quantity: 2 },
      { parts: b, quantity: 1 },
    ]);
    expect(s.total).toBe(2253.51);
    expect(s.fixed).toBe(150);
    expect(cents(s.items) + cents(s.fixed) + cents(s.iva)).toBe(cents(s.total));
  });
});
