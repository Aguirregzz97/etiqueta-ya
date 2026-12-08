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
