import { describe, expect, it } from "vitest";
import {
  applyShapeRule,
  clampSizeIn,
  formatLength,
  fromUnit,
  toUnit,
} from "./units";

describe("units", () => {
  it("converts inches to cm and back", () => {
    expect(toUnit(3, "cm")).toBeCloseTo(7.62);
    expect(toUnit(3, "in")).toBe(3);
    expect(fromUnit(7.62, "cm")).toBeCloseTo(3);
    expect(fromUnit(toUnit(2.37, "cm"), "cm")).toBeCloseTo(2.37, 10);
  });

  it("clamps sizes to 0.5–12 in", () => {
    expect(clampSizeIn(0.2)).toEqual({ value: 0.5, clamped: true });
    expect(clampSizeIn(15)).toEqual({ value: 12, clamped: true });
    expect(clampSizeIn(3)).toEqual({ value: 3, clamped: false });
    expect(clampSizeIn(Number.NaN)).toEqual({ value: 0.5, clamped: true });
  });

  it("formats lengths in the active unit", () => {
    expect(formatLength(3, "in")).toBe("3 in");
    expect(formatLength(3, "cm")).toBe("7.62 cm");
    expect(formatLength(1 / 3, "in")).toBe("0.33 in");
  });

  it("locks circles to equal sides", () => {
    expect(applyShapeRule(3, 2, "circle", "width")).toEqual({
      widthIn: 3,
      heightIn: 3,
    });
    expect(applyShapeRule(3, 2, "circle", "height")).toEqual({
      widthIn: 2,
      heightIn: 2,
    });
    expect(applyShapeRule(3, 2, "oval", "width")).toEqual({
      widthIn: 3,
      heightIn: 2,
    });
  });
});
