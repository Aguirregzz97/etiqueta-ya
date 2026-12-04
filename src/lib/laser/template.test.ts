import { describe, expect, it } from "vitest";
import { LASER_FORMATS, findLaserFormat } from "./formats";
import { fitCaption, labelTemplatePdf } from "./template";

describe("fitCaption", () => {
  const limits = { min: 5, max: 8 };
  it("keeps the long caption when it fits", () => {
    expect(fitCaption(["a long caption", "short"], 600, 800, limits)).toEqual({
      text: "a long caption",
      fontSize: 8,
    });
  });

  it("falls back to the shorter caption, then to none", () => {
    expect(
      fitCaption(["a long caption here", "1 x 1"], 40, 72, limits).text,
    ).toBe("1 x 1");
    expect(fitCaption(["a long caption", "1 x 1"], 10, 72, limits)).toEqual({
      text: "",
      fontSize: 0,
    });
  });
});

describe("labelTemplatePdf", () => {
  it("keeps the caption inside every format's label", () => {
    for (const f of LASER_FORMATS) {
      const pdf = labelTemplatePdf(f);
      const m = /\/F1 ([\d.]+) Tf [\d.]+ [\d.]+ Td \((.*)\) Tj/.exec(pdf);
      if (!m) continue; // too small for any caption
      const [, size, text] = m;
      expect(Number(size) * text.length * 0.55).toBeLessThanOrEqual(
        f.labelWidthIn * 72,
      );
    }
  });

  const pdf = labelTemplatePdf(findLaserFormat("50")!);

  it("is a one-page PDF the size of the label", () => {
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/MediaBox [0 0 108 72]");
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("has a cross-reference table that points at every object", () => {
    const xref = pdf.slice(pdf.indexOf("xref"));
    const offsets = [...xref.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
      Number(m[1]),
    );
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, i) => {
      expect(pdf.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true);
    });
  });

  it("uses only ASCII in the caption", () => {
    expect(/^[\x00-\x7f]*$/.test(pdf)).toBe(true);
  });
});
