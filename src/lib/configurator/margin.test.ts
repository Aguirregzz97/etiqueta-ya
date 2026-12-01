import { describe, expect, it } from "vitest";
import {
  allowedMargins,
  artBox,
  artPath,
  fitMargin,
  marginLabel,
} from "./margin";

describe("margin", () => {
  it("allows every preset on a normal label", () => {
    expect(allowedMargins(3, 2)).toEqual([0, 1 / 16, 1 / 8, 1 / 4]);
  });

  it("drops presets that leave less than 1/4 in of artwork", () => {
    expect(allowedMargins(0.5, 0.5)).toEqual([0, 1 / 16, 1 / 8]);
  });

  it("fits a margin to the largest allowed preset", () => {
    expect(fitMargin(0.25, 0.6, 3)).toBe(0.125);
    expect(fitMargin(0.25, 3, 2)).toBe(0.25);
    expect(fitMargin(0, 0.5, 0.5)).toBe(0);
  });

  it("shrinks the artwork box by the margin on every side", () => {
    expect(artBox(3, 2, 0.125, 1, 1)).toEqual({
      x: 1.125,
      y: 1.125,
      w: 2.75,
      h: 1.75,
    });
  });

  it("insets rectangles evenly", () => {
    expect(artPath("rectangle", 3, 2, 0.125)).toBe(
      "M0.125 0.125H2.875V1.875H0.125Z",
    );
  });

  it("keeps rounded corners concentric", () => {
    expect(artPath("rounded", 3, 2, 1 / 16)).toContain("A0.0625 0.0625");
    expect(artPath("rounded", 3, 2, 1 / 4)).toContain("A0 0");
  });

  it("insets circles and ovals", () => {
    expect(artPath("oval", 4, 2, 0.25)).toContain("A1.75 0.75");
    expect(artPath("circle", 2, 2, 0.25)).toContain("A0.75 0.75");
  });

  it("labels margins in inches as fractions", () => {
    expect([0, 1 / 16, 1 / 8, 1 / 4].map((m) => marginLabel(m, "in"))).toEqual([
      "Sin margen",
      "1/16 in",
      "1/8 in",
      "1/4 in",
    ]);
  });

  it("labels margins in cm with two decimals", () => {
    expect([1 / 16, 1 / 8, 1 / 4].map((m) => marginLabel(m, "cm"))).toEqual([
      "0.16 cm",
      "0.32 cm",
      "0.64 cm",
    ]);
  });
});
