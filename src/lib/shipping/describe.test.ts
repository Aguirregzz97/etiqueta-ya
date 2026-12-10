import { describe, expect, it } from "vitest";
import type { OrderShipping } from "./choices";
import { orderShippingLines } from "./describe";

const base: OrderShipping = {
  source: "envia",
  speed: "standard",
  mxn: 197,
  days: 4,
  carrier: "estafeta",
  carrierName: "Estafeta",
  service: "ground",
  serviceName: "Estafeta Terrestre",
  quoteMxn: 166.42,
  extraMxn: 30,
  parcels: [
    { box: "large", lengthCm: 50, widthCm: 40, heightCm: 30, weightKg: 10 },
    { box: "large", lengthCm: 50, widthCm: 40, heightCm: 30, weightKg: 10 },
  ],
};

describe("orderShippingLines", () => {
  it("tells staff the carrier, the cost and the boxes", () => {
    const lines = orderShippingLines(base);
    expect(lines[0]).toBe("Estafeta · Estafeta Terrestre · Estándar, ~4 días");
    expect(lines[1]).toMatch(
      /^Cotización \$166\.42 \+ extra \$30\.00 → cobrado \$197\.00$/,
    );
    expect(lines[2]).toBe("2 × caja grande 50 × 40 × 30 cm · 10 kg c/u");
  });

  it("lists a single box without a count suffix", () => {
    const lines = orderShippingLines({ ...base, parcels: [base.parcels[0]] });
    expect(lines.at(-1)).toBe("1 × caja grande 50 × 40 × 30 cm · 10 kg");
  });
});
