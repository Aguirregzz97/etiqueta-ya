import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { findChoice, shippingChoices, type EnviaRate } from "./choices";

const env = { ...DEFAULT_SETTINGS.envio, extraMxn: 30 };

const rate = (over: Partial<EnviaRate>): EnviaRate => ({
  carrier: "estafeta",
  carrierDescription: "Estafeta",
  service: "ground",
  serviceDescription: "Estafeta Terrestre",
  dropOff: 0,
  deliveryDate: { dateDifference: 4 },
  totalPrice: 166.42,
  currency: "MXN",
  ...over,
});

describe("shippingChoices", () => {
  it("offers the cheapest door delivery and the cheapest next-day one", () => {
    const choices = shippingChoices(
      [
        rate({}),
        rate({
          service: "express",
          deliveryDate: { dateDifference: 1 },
          totalPrice: 191.72,
        }),
        rate({
          carrier: "dhl",
          service: "express_1200",
          deliveryDate: { dateDifference: 1 },
          totalPrice: 272.81,
        }),
      ],
      env,
    );
    expect(choices.map((c) => [c.speed, c.mxn, c.days, c.service])).toEqual([
      ["standard", 197, 4, "ground"], // 166.42 + 30, rounded up
      ["express", 222, 1, "express"],
    ]);
  });

  it("offers only one choice when the cheapest is already next-day", () => {
    const choices = shippingChoices(
      [
        rate({ deliveryDate: { dateDifference: 1 }, totalPrice: 150 }),
        rate({
          service: "express",
          deliveryDate: { dateDifference: 1 },
          totalPrice: 190,
        }),
      ],
      env,
    );
    expect(choices.map((c) => c.speed)).toEqual(["standard"]);
  });

  it("never sends to a branch; drops off at one only when allowed", () => {
    const toBranch = rate({ dropOff: 2, totalPrice: 14 });
    const fromBranch = rate({ dropOff: 1, totalPrice: 12 });
    expect(shippingChoices([toBranch], env)).toEqual([]);
    expect(shippingChoices([fromBranch], env)).toEqual([]);
    expect(
      shippingChoices([fromBranch], { ...env, branchDropOff: true })[0].mxn,
    ).toBe(42);
  });

  it("skips carriers not allowed in Ajustes and unusable prices", () => {
    // A carrier Envia answered for that isn't ours (only Estafeta).
    expect(shippingChoices([rate({ carrier: "dhl" })], env)).toEqual([]);
    expect(shippingChoices([rate({ totalPrice: 0 })], env)).toEqual([]);
    expect(shippingChoices([rate({ currency: "USD" })], env)).toEqual([]);
  });

  it("prefers the faster rate at the same price", () => {
    const [standard] = shippingChoices(
      [
        rate({ deliveryDate: { dateDifference: 5 } }),
        rate({ service: "saver", deliveryDate: { dateDifference: 3 } }),
      ],
      env,
    );
    expect(standard.service).toBe("saver");
  });
});

describe("findChoice", () => {
  it("finds a speed or says it isn't offered", () => {
    const [standard] = shippingChoices([rate({})], env);
    expect(findChoice([standard], "standard")).toBe(standard);
    expect(findChoice([standard], "express")).toBeNull();
  });
});

describe("same price after rounding", () => {
  it("offers only the faster service, so each price is one service", () => {
    const choices = shippingChoices(
      [
        rate({ totalPrice: 188.1 }), // 4 days → $219
        rate({
          service: "express",
          deliveryDate: { dateDifference: 1 },
          totalPrice: 188.9, // next day → $219
        }),
      ],
      env,
    );
    expect(choices.map((c) => [c.speed, c.mxn, c.service])).toEqual([
      ["standard", 219, "express"],
    ]);
  });
});
