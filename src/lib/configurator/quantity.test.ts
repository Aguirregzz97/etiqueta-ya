import { describe, expect, it } from "vitest";
import { effectiveLabels, labelPresets, minLabels } from "./quantity";

describe("quantity", () => {
  it("needs the minimum sheets' worth of labels", () => {
    expect(minLabels(21, 10)).toBe(210);
    expect(minLabels(21, 40)).toBe(840);
  });

  it("offers the minimum, then 50, 100 and 200 sheets, as label counts", () => {
    expect(labelPresets(21, 10)).toEqual([210, 1050, 2100, 4200]);
    expect(labelPresets(21, 100)).toEqual([2100, 4200]);
    expect(labelPresets(0, 10)).toEqual([]);
  });

  it("raises a request below the minimum and keeps larger ones", () => {
    expect(effectiveLabels(100, 21, 10)).toBe(210);
    expect(effectiveLabels(1000, 21, 10)).toBe(1000);
  });
});
