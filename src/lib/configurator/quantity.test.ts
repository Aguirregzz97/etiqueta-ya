import { describe, expect, it } from "vitest";
import { effectiveLabels, labelPresets, minLabels } from "./quantity";

describe("quantity", () => {
  it("needs 40 sheets' worth of labels", () => {
    expect(minLabels(21)).toBe(840);
  });

  it("offers 40, 50, 100 and 200 sheets as label counts", () => {
    expect(labelPresets(21)).toEqual([840, 1050, 2100, 4200]);
    expect(labelPresets(0)).toEqual([]);
  });

  it("raises a request below the minimum and keeps larger ones", () => {
    expect(effectiveLabels(100, 21)).toBe(840);
    expect(effectiveLabels(1000, 21)).toBe(1000);
  });
});
