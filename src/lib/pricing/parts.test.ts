import { describe, expect, it } from "vitest";
import {
  partsFromGross,
  partsFromQuote,
  partsWithShipping,
  sumParts,
} from "./parts";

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
      shipping: 0,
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

describe("partsWithShipping", () => {
  it("adds $150 with IVA included: Envío before IVA, its IVA in the IVA row", () => {
    const base = partsFromGross(116);
    const p = partsWithShipping(base, 150);
    expect(p.shipping).toBe(129.31);
    expect(p.iva).toBe(Math.round((base.iva + 20.69) * 100) / 100);
    expect(p.total).toBe(266);
    expect(Math.round((p.items + p.fixed + p.shipping + p.iva) * 100)).toBe(
      Math.round(p.total * 100),
    );
  });
  it("leaves parts alone for free shipping", () => {
    const base = partsFromGross(116);
    expect(partsWithShipping(base, 0)).toEqual(base);
  });
  it("starts every breakdown with no shipping", () => {
    expect(partsFromGross(116).shipping).toBe(0);
    expect(
      sumParts([{ parts: partsFromGross(116), quantity: 2 }]).shipping,
    ).toBe(0);
  });
});
