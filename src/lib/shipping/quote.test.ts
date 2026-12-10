import { describe, expect, it } from "vitest";
import { isPostalCode } from "./quote";

describe("isPostalCode", () => {
  it("accepts exactly five digits", () => {
    expect(isPostalCode("64000")).toBe(true);
    expect(isPostalCode("01000")).toBe(true);
    for (const bad of ["6400", "640000", "64 00", "abcde", "", 64000, null]) {
      expect(isPostalCode(bad)).toBe(false);
    }
  });
});
