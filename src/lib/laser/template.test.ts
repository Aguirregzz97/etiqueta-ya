import { describe, expect, it } from "vitest";
import { findLaserFormat } from "./formats";
import { labelTemplatePdf } from "./template";

describe("labelTemplatePdf", () => {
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
