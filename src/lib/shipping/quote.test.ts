import { describe, expect, it } from "vitest";
import { isPostalCode, shippingQuote } from "./quote";

describe("isPostalCode", () => {
  it("accepts exactly five digits", () => {
    expect(isPostalCode("64000")).toBe(true);
    expect(isPostalCode("01000")).toBe(true);
    for (const bad of ["6400", "640000", "64 00", "abcde", "", 64000, null]) {
      expect(isPostalCode(bad)).toBe(false);
    }
  });
});

describe("shippingQuote", () => {
  it("is the flat price for any valid CP, null for an invalid one", () => {
    expect(shippingQuote("64000", { flatMxn: 150 })).toBe(150);
    expect(shippingQuote("97000", { flatMxn: 150 })).toBe(150);
    expect(shippingQuote("123", { flatMxn: 150 })).toBeNull();
  });
});
