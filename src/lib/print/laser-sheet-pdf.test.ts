import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { findLaserFormat } from "@/lib/laser/formats";
import { buildLaserSheetPdf } from "./laser-sheet-pdf";

// 1×1 red PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

async function read(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(0);
  const xobjects = page.node.Resources()?.lookup(PDFName.of("XObject"));
  const refs =
    xobjects instanceof PDFDict
      ? new Set(xobjects.entries().map(([, ref]) => ref.toString()))
      : new Set();
  const prefs = doc.catalog.lookup(PDFName.of("ViewerPreferences"));
  return {
    size: page.getSize(),
    embedded: refs.size,
    placements: xobjects instanceof PDFDict ? xobjects.entries().length : 0,
    printScaling:
      prefs instanceof PDFDict
        ? String(prefs.get(PDFName.of("PrintScaling")))
        : null,
  };
}

describe("buildLaserSheetPdf", () => {
  const format = findLaserFormat("30")!;

  it("is one letter page with the design in every label, embedded once", async () => {
    const bytes = await buildLaserSheetPdf({
      format,
      fit: "contain",
      design: { format: "png", bytes: PNG },
    });
    const r = await read(bytes);
    expect(r.size).toEqual({ width: 612, height: 792 });
    expect(r.embedded).toBe(1);
    expect(r.placements).toBe(30);
  });

  it("places a moved and bled sheet the same way", async () => {
    const plain = await buildLaserSheetPdf({
      format,
      fit: "cover",
      design: { format: "png", bytes: PNG },
    });
    const moved = await buildLaserSheetPdf({
      format,
      fit: "cover",
      design: { format: "png", bytes: PNG },
      adjust: { offsetXMm: -0.5, offsetYMm: 0.25, bleedMm: 0.75 },
    });
    const r = await read(moved);
    // Still embedded once; the bleed draws it again at each edge.
    expect(r.embedded).toBe(1);
    expect(r.placements).toBeGreaterThan(30);
    expect(Buffer.from(moved).equals(Buffer.from(plain))).toBe(false);
  });

  it("asks viewers to print at 100 %", async () => {
    const bytes = await buildLaserSheetPdf({
      format,
      fit: "cover",
      design: null,
    });
    expect((await read(bytes)).printScaling).toBe("/None");
  });

  it("still makes the sheet for a design it can't place", async () => {
    const bytes = await buildLaserSheetPdf({
      format,
      fit: "contain",
      design: { format: "cdr", bytes: new Uint8Array([1]) },
    });
    const r = await read(bytes);
    expect(r.size).toEqual({ width: 612, height: 792 });
    expect(r.embedded).toBe(0);
  });
});
