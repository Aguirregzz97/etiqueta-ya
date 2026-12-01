import { describe, expect, it } from "vitest";
import { parseLabelCount } from "./label-count";

describe("parseLabelCount", () => {
  it.each([
    ["1,000", 1000],
    ["2500", 2500],
    ["1 000", 1000],
    ["1000000", 1000000],
    ["1.5", null],
    ["abc", null],
    ["0", null],
    ["1000001", null],
  ])("parses %j as %j", (text, expected) => {
    expect(parseLabelCount(text)).toBe(expected);
  });
});
