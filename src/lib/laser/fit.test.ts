import { describe, expect, it } from "vitest";
import { findLaserFormat } from "./formats";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  designRatioOf,
  effectiveFit,
  fillTrimIn,
  fitBadge,
  fitsFormat,
  fitDirection,
  matchesRatio,
} from "./fit";
import { fitOptionNote } from "./fit-text";

const f = (id: string) => findLaserFormat(id)!;

describe("effectiveFit", () => {
  it("fills the label when the design has its shape, so no white line shows", () => {
    // 1250 × 470 px on 2.625 × 1″: 1.3% wider, "Cabe perfecto". Shown whole
    // it left ~0.17 mm of white above and below every label.
    expect(effectiveFit(1250 / 470, f("30"), "contain")).toBe("cover");
    expect(effectiveFit(2.625, f("30"), "contain")).toBe("cover");
  });

  it("uses the customer's choice when the shape differs", () => {
    expect(effectiveFit(1, f("30"), "contain")).toBe("contain");
    expect(effectiveFit(1, f("30"), "cover")).toBe("cover");
  });

  it("shows a design it can't measure whole", () => {
    expect(effectiveFit(null, f("30"), "cover")).toBe("contain");
  });

  it("asks instead of trimming more than 1 mm a side on a big label", () => {
    // 2.9% narrower than the 8.5 × 11″ sheet: within the 3% proportion,
    // but filling it would trim ~4 mm top and bottom.
    const ratio = (8.5 / 11) * (1 - 0.029);
    expect(matchesRatio(ratio, 8.5 / 11)).toBe(true);
    expect(fillTrimIn(ratio, f("1")) * 25.4).toBeGreaterThan(3.5);
    expect(fitsFormat(ratio, f("1"))).toBe(false);
    expect(fitDirection(ratio, f("1"))).toBe("taller");
    expect(effectiveFit(ratio, f("1"), "contain")).toBe("contain");
    expect(fitBadge(ratio, f("1"), "contain", "1")).toBe("closest");
    // The same 1.3% on a 1″ label trims ~0.2 mm: it fits.
    expect(fillTrimIn(1250 / 470, f("30")) * 25.4).toBeLessThan(1);
    expect(fitsFormat(1250 / 470, f("30"))).toBe(true);
  });
});

describe("matching", () => {
  it("allows 3% of difference", () => {
    expect(matchesRatio(1.5 * 1.029, 1.5)).toBe(true);
    expect(matchesRatio(1.5 * 1.05, 1.5)).toBe(false);
  });
  it("picks the closest format for square, wide and tall designs", () => {
    expect(bestFormatId(1)).toBe("1");
    expect(bestFormatId(1.5)).toBe("50");
    expect(bestFormatId(2.6)).toBe("30");
    expect(bestFormatId(4)).toBe("80");
    expect(bestFormatId(0.7)).toBe("1");
  });
});

describe("designRatioOf", () => {
  it("measures images and gives up on placeholders", () => {
    expect(
      designRatioOf({
        kind: "image",
        fileName: "a.png",
        format: "png",
        src: "x",
        widthPx: 300,
        heightPx: 200,
      }),
    ).toBe(1.5);
    expect(
      designRatioOf({
        kind: "placeholder",
        fileName: "a.cdr",
        format: "cdr",
        reason: "cdr",
      }),
    ).toBeNull();
  });
  it("uses a PDF's exact page size over its rounded pixels", () => {
    expect(
      designRatioOf({
        kind: "image",
        fileName: "a.pdf",
        format: "pdf",
        src: "x",
        widthPx: 2000,
        heightPx: 571,
        physicalSizeIn: { width: 1.75, height: 0.5 },
      }),
    ).toBe(3.5);
  });
  it("gives up on an SVG without a size", () => {
    expect(
      designRatioOf({
        kind: "image",
        fileName: "a.svg",
        format: "svg",
        src: "x",
        widthPx: 1000,
        heightPx: 1000,
        sizeUnknown: true,
      }),
    ).toBeNull();
  });
});

describe("fitBadge", () => {
  it("is perfect on a format with the design's shape", () => {
    expect(fitBadge(1.5, f("50"), "contain", "50")).toBe("perfect");
  });
  it("marks the closest format when none matches", () => {
    expect(fitBadge(1.35, f("50"), "contain", "50")).toBe("closest");
  });
  it("says what happens on the others", () => {
    expect(fitBadge(1.35, f("30"), "contain", "50")).toBe("bordes");
    expect(fitBadge(1.35, f("30"), "cover", "50")).toBe("recorte");
  });
  it("words them plainly", () => {
    expect(FIT_BADGE_TEXT).toEqual({
      perfect: "✓ Cabe perfecto",
      closest: "La más parecida",
      bordes: "Quedan bordes",
      recorte: "Se recorta",
    });
  });
});

describe("fitDirection and fit notes", () => {
  it("tells which way the design differs", () => {
    expect(fitDirection(1.5, f("50"))).toBeNull();
    expect(fitDirection(4, f("50"))).toBe("wider");
    expect(fitDirection(0.5, f("50"))).toBe("taller");
  });
  it("explains each option for that direction", () => {
    expect(fitOptionNote("contain", "wider")).toBe(
      "Queda espacio en blanco arriba y abajo.",
    );
    expect(fitOptionNote("contain", "taller")).toBe(
      "Queda espacio en blanco a los lados.",
    );
    expect(fitOptionNote("cover", "wider")).toBe(
      "Se recorta un poco a los lados.",
    );
    expect(fitOptionNote("cover", "taller")).toBe(
      "Se recorta un poco arriba y abajo.",
    );
  });
});
