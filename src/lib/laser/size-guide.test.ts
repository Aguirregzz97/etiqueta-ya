import { describe, expect, it } from "vitest";
import { exactSizes, fixAdvice, ratioLabel, shapeSentence } from "./size-guide";

describe("shapeSentence", () => {
  it("says how much wider or taller the label is, in words", () => {
    expect(shapeSentence(2.625, 1)).toBe(
      "Una etiqueta de 2⅝ × 1″ es 2.6 veces más ancha que alta.",
    );
    expect(shapeSentence(8.5, 11)).toBe(
      "Una etiqueta de 8½ × 11″ es 1.3 veces más alta que ancha.",
    );
    expect(shapeSentence(2, 2)).toBe("Una etiqueta de 2 × 2″ es cuadrada.");
    expect(shapeSentence(2.04, 2)).toContain("es cuadrada.");
  });
});

describe("exactSizes", () => {
  it("gives the size in inches, centimeters and pixels at 300 dpi", () => {
    expect(exactSizes(2.625, 1)).toEqual({
      inches: "2⅝ × 1 in",
      cm: "6.67 × 2.54 cm",
      px: "788 × 300 px",
    });
    expect(exactSizes(8.5, 11)).toEqual({
      inches: "8½ × 11 in",
      cm: "21.59 × 27.94 cm",
      px: "2550 × 3300 px",
    });
  });
});

describe("fixAdvice", () => {
  it("tells how to change the design", () => {
    expect(fixAdvice("wider")).toBe(
      "Tu diseño es más ancho que la etiqueta: hazlo más alto o recorta los lados.",
    );
    expect(fixAdvice("taller")).toBe(
      "Tu diseño es más alto que la etiqueta: hazlo más ancho o recorta arriba y abajo.",
    );
    expect(fixAdvice(null)).toBe(
      "✓ Tu diseño ya tiene la forma de esta etiqueta.",
    );
  });
});

describe("ratioLabel", () => {
  it("writes the proportion for those who want it", () => {
    expect(ratioLabel(2.625, 1)).toBe("2.63 : 1");
    expect(ratioLabel(1.5, 1)).toBe("1.5 : 1");
    expect(ratioLabel(8.5, 11)).toBe("1 : 1.29");
    expect(ratioLabel(2, 2)).toBe("1 : 1");
  });
});
