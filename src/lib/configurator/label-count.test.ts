import { describe, expect, it } from "vitest";
import { parseLabelCount } from "./label-count";

describe("parseLabelCount", () => {
  it.each([
    ["1,000", 1000],
    ["2500", 2500],
    ["1 000", 1000],
    [" 840 ", 840],
    ["1,000,000", 1000000],
  ])("reads %j as %d", (text, value) => {
    expect(parseLabelCount(text)).toEqual({ ok: true, value });
  });

  it.each(["1.5", "1,5", "12,34", "1,0000", "abc", "", "0", "-5"])(
    "rejects %j as invalid",
    (text) => {
      expect(parseLabelCount(text)).toEqual({ ok: false, reason: "invalid" });
    },
  );

  it.each(["1000001", "2,000,000"])("flags %j as over the cap", (text) => {
    expect(parseLabelCount(text)).toEqual({ ok: false, reason: "over-cap" });
  });
});
