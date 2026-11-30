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

  it("clamps sizes to the printable area in either orientation", () => {
    expect(clampSizeIn(0.2, 3)).toEqual({
      widthIn: 0.5,
      heightIn: 3,
      clamped: true,
    });
    expect(clampSizeIn(20, 2)).toEqual({
      widthIn: 15.8937,
      heightIn: 2,
      clamped: true,
    });
    expect(clampSizeIn(2, 20)).toEqual({
      widthIn: 2,
      heightIn: 15.8937,
      clamped: true,
    });
    expect(clampSizeIn(12, 11)).toEqual({
      widthIn: 12,
      heightIn: 9.89763,
      clamped: true,
    });
    expect(clampSizeIn(3, 2)).toEqual({
      widthIn: 3,
      heightIn: 2,
      clamped: false,
    });
    expect(clampSizeIn(Number.NaN, 2)).toEqual({
      widthIn: 0.5,
      heightIn: 2,
      clamped: true,
    });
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
