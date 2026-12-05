import { describe, expect, it } from "vitest";
import { parseEmailList } from "./email-list";

describe("parseEmailList", () => {
  it("splits on commas, trims, drops blanks and repeats", () => {
    expect(parseEmailList(" a@x.com, b@y.com ,,a@x.com ")).toEqual([
      "a@x.com",
      "b@y.com",
    ]);
  });
  it("is empty for unset or blank", () => {
    expect(parseEmailList(undefined)).toEqual([]);
    expect(parseEmailList("  ")).toEqual([]);
  });
  it("keeps a single address", () => {
    expect(parseEmailList("shop@x.com")).toEqual(["shop@x.com"]);
  });
});
