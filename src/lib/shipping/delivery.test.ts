import { describe, expect, it } from "vitest";
import {
  addressFromStripe,
  addressLines,
  deliverySchema,
  isFulfillment,
  postalCodeMismatch,
} from "./delivery";

describe("deliverySchema", () => {
  it("accepts pickup, and shipping with a valid CP", () => {
    expect(deliverySchema.safeParse({ method: "pickup" }).success).toBe(true);
    expect(
      deliverySchema.safeParse({ method: "shipping", postalCode: "64000" })
        .success,
    ).toBe(true);
  });
  it("refuses shipping without a valid CP, and unknown methods", () => {
    expect(deliverySchema.safeParse({ method: "shipping" }).success).toBe(
      false,
    );
    expect(
      deliverySchema.safeParse({ method: "shipping", postalCode: "640" })
        .success,
    ).toBe(false);
    expect(deliverySchema.safeParse({ method: "drone" }).success).toBe(false);
  });
});

describe("isFulfillment", () => {
  it("knows the two methods", () => {
    expect(isFulfillment("pickup")).toBe(true);
    expect(isFulfillment("shipping")).toBe(true);
    expect(isFulfillment("x")).toBe(false);
  });
});

const stripeDetails = {
  name: "Ana López",
  address: {
    line1: "Av. Constitución 100",
    line2: "Col. Centro",
    city: "Monterrey",
    state: "NL",
    postal_code: "64000",
    country: "MX",
  },
};

describe("addressFromStripe", () => {
  it("copies Stripe's shipping details", () => {
    expect(addressFromStripe(stripeDetails)).toEqual({
      name: "Ana López",
      line1: "Av. Constitución 100",
      line2: "Col. Centro",
      city: "Monterrey",
      state: "NL",
      postalCode: "64000",
      country: "MX",
    });
  });
  it("is null without an address", () => {
    expect(addressFromStripe(null)).toBeNull();
    expect(addressFromStripe({ name: "Ana", address: null })).toBeNull();
  });
});

describe("addressLines", () => {
  it("formats the address for a page or an email", () => {
    expect(addressLines(addressFromStripe(stripeDetails)!)).toEqual([
      "Ana López",
      "Av. Constitución 100",
      "Col. Centro",
      "64000 Monterrey, NL",
    ]);
  });
});

describe("postalCodeMismatch", () => {
  const address = addressFromStripe(stripeDetails)!;
  it("reports a different CP on a shipping order", () => {
    expect(
      postalCodeMismatch({
        fulfillment: "shipping",
        shippingPostalCode: "66220",
        shippingAddress: address,
      }),
    ).toEqual({ quoted: "66220", actual: "64000" });
  });
  it("is null when they match, for pickup, or without an address", () => {
    expect(
      postalCodeMismatch({
        fulfillment: "shipping",
        shippingPostalCode: "64000",
        shippingAddress: address,
      }),
    ).toBeNull();
    expect(
      postalCodeMismatch({
        fulfillment: "pickup",
        shippingPostalCode: null,
        shippingAddress: null,
      }),
    ).toBeNull();
    expect(
      postalCodeMismatch({
        fulfillment: "shipping",
        shippingPostalCode: "64000",
        shippingAddress: null,
      }),
    ).toBeNull();
  });
});
