import { describe, expect, it } from "vitest";
import { layoutSheet } from "./sheet-layout";
import {
  applyShapeRule,
  clampSizeIn,
  fitAspectIn,
  formatLength,
  formatSizeInput,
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

describe("size clamp / sheet fit guarantee", () => {
  it("every clamped size fits on the sheet", () => {
    const sizes: number[] = [];
    for (let v = 0.3; v <= 17; v += 0.35) sizes.push(v);
    for (const w of sizes) {
      for (const h of sizes) {
        const c = clampSizeIn(w, h);
        expect(layoutSheet(c.widthIn, c.heightIn).perSheet).toBeGreaterThan(0);
      }
    }
  });
});

describe("fitAspectIn", () => {
  it("leaves in-range sizes unchanged", () => {
    expect(fitAspectIn(3, 2)).toEqual({ widthIn: 3, heightIn: 2 });
  });

  it("scales an oversized size down, keeping the aspect ratio", () => {
    const r = fitAspectIn(20, 10);
    expect(r.widthIn).toBeCloseTo(15.8937, 4);
    expect(r.heightIn).toBeCloseTo(7.94685, 5);
  });

  it("scales a thin size up until the short side reaches the minimum", () => {
    const r = fitAspectIn(3, 0.15);
    expect(r.widthIn).toBeCloseTo(10, 9);
    expect(r.heightIn).toBeCloseTo(0.5, 9);
  });

  it("only scales down when scaling up would overflow the long side", () => {
    const r = fitAspectIn(30, 0.5);
    expect(r.widthIn).toBeCloseTo(15.8937, 4);
    expect(r.heightIn).toBeLessThan(0.5);
  });
});

describe("formatSizeInput", () => {
  it("keeps up to 5 decimals and drops trailing zeros", () => {
    expect(formatSizeInput(6.5 / 2.54, "in")).toBe("2.55906");
    expect(formatSizeInput(9.89763, "in")).toBe("9.89763");
    expect(formatSizeInput(3, "in")).toBe("3");
    expect(formatSizeInput(1 / 3, "in")).toBe("0.33333");
  });

  it("round-trips a cm value typed by the customer", () => {
    expect(formatSizeInput(fromUnit(7.9, "cm"), "cm")).toBe("7.9");
    expect(formatSizeInput(fromUnit(16.7, "cm"), "cm")).toBe("16.7");
  });
});
