import { describe, expect, it } from "vitest";
import { isForeignKeyViolation } from "./errors";

describe("isForeignKeyViolation", () => {
  it("finds the code on the error or the error it wraps", () => {
    expect(isForeignKeyViolation({ code: "23503" })).toBe(true);
    expect(
      isForeignKeyViolation(
        Object.assign(new Error("query failed"), { cause: { code: "23503" } }),
      ),
    ).toBe(true);
  });

  it("is false for other errors", () => {
    expect(isForeignKeyViolation({ code: "23505" })).toBe(false);
    expect(isForeignKeyViolation(new Error("x"))).toBe(false);
    expect(isForeignKeyViolation(null)).toBe(false);
  });
});
