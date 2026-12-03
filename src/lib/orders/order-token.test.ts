import { describe, expect, it } from "vitest";
import { signOrderToken, verifyOrderToken } from "./order-token";

const id = "0b6f7c1e-0000-4000-8000-000000000001";
const other = "0b6f7c1e-0000-4000-8000-000000000002";

describe("order link tokens", () => {
  it("accepts the token signed for that order", () => {
    const token = signOrderToken(id, "s3cret");
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(verifyOrderToken(id, token, "s3cret")).toBe(true);
  });

  it("rejects another order's token, another secret, and junk", () => {
    const token = signOrderToken(id, "s3cret");
    expect(verifyOrderToken(other, token, "s3cret")).toBe(false);
    expect(verifyOrderToken(id, token, "other")).toBe(false);
    expect(verifyOrderToken(id, undefined, "s3cret")).toBe(false);
    expect(verifyOrderToken(id, ["x"], "s3cret")).toBe(false);
    expect(verifyOrderToken(id, token.slice(1), "s3cret")).toBe(false);
  });
});
