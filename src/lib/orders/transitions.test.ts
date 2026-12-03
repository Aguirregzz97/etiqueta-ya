import { describe, expect, it } from "vitest";
import { transitionFor } from "./transitions";

describe("transitionFor", () => {
  it("marks a card payment paid", () => {
    expect(transitionFor("checkout.session.completed", "paid")).toEqual({
      from: "pending",
      to: "paid",
    });
  });
  it("waits for a delayed method", () => {
    expect(transitionFor("checkout.session.completed", "unpaid")).toEqual({
      from: "pending",
      to: "awaiting_payment",
    });
  });
  it("settles a delayed method", () => {
    expect(
      transitionFor("checkout.session.async_payment_succeeded", "paid"),
    ).toEqual({ from: "awaiting_payment", to: "paid" });
    expect(
      transitionFor("checkout.session.async_payment_failed", "unpaid"),
    ).toEqual({ from: "awaiting_payment", to: "canceled" });
  });
  it("cancels an expired session", () => {
    expect(transitionFor("checkout.session.expired", "unpaid")).toEqual({
      from: "pending",
      to: "canceled",
    });
  });
  it("ignores everything else", () => {
    expect(
      transitionFor("checkout.session.completed", "no_payment_required"),
    ).toBeNull();
    expect(transitionFor("payment_intent.succeeded", "paid")).toBeNull();
    expect(transitionFor("checkout.session.completed", undefined)).toBeNull();
  });
});
