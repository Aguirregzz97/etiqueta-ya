import { describe, expect, it } from "vitest";
import { findLaserFormat } from "./formats";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  designRatioOf,
  fitBadge,
  fitSentence,
  formatRatio,
  designRatioText,
  designShape,
  matchesRatio,
} from "./fit";

const f = (id: string) => findLaserFormat(id)!;

describe("formatRatio", () => {
  it("uses small whole numbers when they are exact", () => {
    expect(formatRatio(2, 2)).toBe("1 : 1");
    expect(formatRatio(1.5, 1)).toBe("3 : 2");
  });
  it("falls back to a decimal against 1", () => {
    expect(formatRatio(2.625, 1)).toBe("2.63 : 1");
    expect(formatRatio(1.75, 0.5)).toBe("7 : 2");
    expect(formatRatio(8.5, 11)).toBe("0.77 : 1");
  });
});

describe("designShape", () => {
  it("names the design's orientation", () => {
    expect(designShape(1)).toBe("square");
    expect(designShape(1.02)).toBe("square");
    expect(designShape(1.5)).toBe("wide");
    expect(designShape(2 / 3)).toBe("tall");
  });
});

describe("designRatioText", () => {
  it("reads exactly like the format it matches", () => {
    expect(designRatioText(2000 / 571)).toBe("7 : 2");
    expect(designRatioText(2625 / 1001)).toBe("2.63 : 1");
    expect(designRatioText(1000 / 667)).toBe("3 : 2");
  });
  it("rounds to simple ratios, tall ones included", () => {
    expect(designRatioText(1000 / 1497)).toBe("2 : 3");
    expect(designRatioText(1)).toBe("1 : 1");
    expect(designRatioText(1920 / 1080)).toBe("1.78 : 1");
  });
  it("falls back to decimals, never below 1 on the left", () => {
    expect(designRatioText(1 / 2.37)).toBe("1 : 2.37");
    expect(designRatioText(4.37)).toBe("4.37 : 1");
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

describe("badges", () => {
  it("marks the best match, then what happens on the others", () => {
    expect(fitBadge(1.5, f("50"), "contain", "50")).toBe("best");
    expect(fitBadge(1.5, f("30"), "contain", "50")).toBe("bordes");
    expect(fitBadge(1.5, f("30"), "cover", "50")).toBe("recorte");
    expect(FIT_BADGE_TEXT.best).toBe("✓ Encaja mejor");
  });
});

describe("fitSentence", () => {
  it("says when the proportion is right", () => {
    expect(fitSentence(1.5, f("50"), "contain")).toBe(
      "✓ Tu diseño tiene la proporción correcta.",
    );
  });
  it("explains borders and cropping in plain words", () => {
    expect(fitSentence(1, f("30"), "contain")).toBe(
      "Tu archivo es cuadrado: quedarán bordes a los lados.",
    );
    expect(fitSentence(1, f("30"), "cover")).toBe(
      "Tu archivo es cuadrado: se recortará arriba y abajo.",
    );
    expect(fitSentence(4, f("50"), "contain")).toBe(
      "Tu diseño es más ancho que la etiqueta: quedarán bordes arriba y abajo.",
    );
    expect(fitSentence(4, f("50"), "cover")).toBe(
      "Tu diseño es más ancho que la etiqueta: se recortarán los lados.",
    );
    expect(fitSentence(0.5, f("50"), "contain")).toBe(
      "Tu diseño es más alto que la etiqueta: quedarán bordes a los lados.",
    );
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
