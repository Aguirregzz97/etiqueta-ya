import { describe, expect, it, vi } from "vitest";
import { runPaidEffects, type PaidEffects } from "./on-paid";
import type { OrderRecord } from "./types";

const order = {
  id: "o1",
  number: 1001,
  status: "paid",
  stage: "new",
  ownerUserId: "u1",
  ownerGuestId: null,
  email: "a@example.com",
  name: "Ana",
  phone: null,
  totalCentavos: 50000,
  fulfillment: "pickup",
  shippingCentavos: 0,
  shippingPostalCode: null,
  shippingQuote: null,
  shippingOffers: null,
  shippingIssue: null,
  shippingAddress: null,
  billing: null,
  carrier: null,
  trackingNumber: null,
  stripePaymentIntentId: "pi_1",
  notifiedAt: null,
  createdAt: new Date(),
  paidAt: new Date(),
  lines: [],
} satisfies OrderRecord;

function fx(overrides: Partial<PaidEffects> = {}) {
  const calls: string[] = [];
  const effects: PaidEffects = {
    removeCartLines: vi.fn(async () => void calls.push("cart")),
    ensurePaidEvent: vi.fn(async () => void calls.push("event")),
    sendShopEmail: vi.fn(async () => (calls.push("shop"), true)),
    sendConfirmation: vi.fn(async () => (calls.push("customer"), true)),
    log: vi.fn(),
    ...overrides,
  };
  return { effects, calls };
}

describe("runPaidEffects", () => {
  it("records the event, emails the shop, then the customer", async () => {
    const { effects, calls } = fx();
    await runPaidEffects(order, effects);
    expect(calls).toEqual(["cart", "event", "shop", "customer"]);
  });

  it("skips the shop email once it was sent", async () => {
    const { effects, calls } = fx();
    await runPaidEffects({ ...order, notifiedAt: new Date() }, effects);
    expect(calls).toEqual(["cart", "event", "customer"]);
  });

  it("throws when the shop email fails, before emailing the customer", async () => {
    const { effects } = fx({ sendShopEmail: vi.fn(async () => false) });
    await expect(runPaidEffects(order, effects)).rejects.toThrow();
    expect(effects.sendConfirmation).not.toHaveBeenCalled();
  });

  it("never fails because of the customer email", async () => {
    const { effects } = fx({
      sendConfirmation: vi.fn(async () => {
        throw new Error("resend down");
      }),
    });
    await expect(runPaidEffects(order, effects)).resolves.toBeUndefined();
    expect(effects.log).toHaveBeenCalled();
  });
});
