import { PDFDict, PDFDocument, PDFName, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { printLayout } from "./line-layout";
import { buildPlanillaPdf, designArt, displayedSize } from "./planilla-pdf";

// 1×1 red PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

const config = {
  material: "satin-gloss" as const,
  laminate: "none" as const,
  shape: "rounded" as const,
  widthIn: 3,
  heightIn: 2,
  labels: 100,
};

async function xobjects(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(0);
  const resources = page.node.Resources();
  const dict = resources?.lookup(PDFName.of("XObject"));
  // pdf-lib names each placement separately; they point at one object.
  const refs =
    dict instanceof PDFDict
      ? new Set(dict.entries().map(([, ref]) => ref.toString()))
      : new Set();
  return { size: page.getSize(), count: refs.size };
}

describe("buildPlanillaPdf", () => {
  const layout = printLayout(config, DEFAULT_SETTINGS.digital);

  it("is an 11 × 17 page in the layout's orientation with the design once", async () => {
    const bytes = await buildPlanillaPdf({
      layout,
      config,
      bleedIn: 1 / 25.4,
      design: { format: "png", bytes: PNG },
    });
    const { size, count } = await xobjects(bytes);
    expect(size).toEqual(
      layout.orientation === "portrait"
        ? { width: 792, height: 1224 }
        : { width: 1224, height: 792 },
    );
    // One embedded image, placed at every label.
    expect(count).toBe(1);
  });

  it("embeds a PDF design as a vector page", async () => {
    const art = await PDFDocument.create();
    art
      .addPage([216, 144])
      .drawRectangle({ x: 10, y: 10, width: 50, height: 50 });
    const bytes = await buildPlanillaPdf({
      layout,
      config,
      bleedIn: 0,
      design: { format: "pdf", bytes: await art.save() },
    });
    expect((await xobjects(bytes)).count).toBe(1);
  });

  it("still makes the sheet for a design it can't place", async () => {
    for (const design of [
      { format: "cdr" as const, bytes: new Uint8Array([1, 2, 3]) },
      { format: "pdf" as const, bytes: new Uint8Array([1, 2, 3]) },
      null,
    ]) {
      const bytes = await buildPlanillaPdf({
        layout,
        config,
        bleedIn: 0,
        design,
      });
      const { count } = await xobjects(bytes);
      expect(count).toBe(0);
    }
  });
});

describe("designArt", () => {
  it("uses the PDF's crop box, like the preview, not the whole page", async () => {
    const src = await PDFDocument.create();
    const page = src.addPage([300, 200]);
    page.drawRectangle({ x: 0, y: 0, width: 300, height: 200 });
    // Exported with 18 pt of bleed and crop marks around a 264 × 164 design.
    page.setCropBox(18, 18, 264, 164);
    const doc = await PDFDocument.create();
    const art = await designArt(doc, {
      format: "pdf",
      bytes: await src.save(),
    });
    expect(art).toMatchObject({ w: 264, h: 164, turn: 0 });
  });

  it("uses the TrimBox for uploads read with it, the crop box otherwise", async () => {
    const src = await PDFDocument.create();
    const page = src.addPage([542, 202]);
    page.drawRectangle({ x: 9, y: 9, width: 524, height: 184 });
    // A CorelDRAW export: 9 pt of empty bleed around a 524 × 184 label.
    page.setTrimBox(9, 9, 524, 184);
    const bytes = await src.save();
    const doc = await PDFDocument.create();
    const trimmed = await designArt(doc, {
      format: "pdf",
      bytes,
      pdfBox: "trim",
    });
    expect(trimmed).toMatchObject({ w: 524, h: 184 });
    const older = await designArt(doc, { format: "pdf", bytes });
    expect(older).toMatchObject({ w: 542, h: 202 });
  });

  it("ignores a malformed TrimBox (old uploads print as before)", async () => {
    const src = await PDFDocument.create();
    const page = src.addPage([300, 200]);
    page.drawRectangle({ x: 0, y: 0, width: 300, height: 200 });
    page.node.set(PDFName.of("TrimBox"), src.context.obj([0, 0, 100]));
    const bytes = await src.save();
    const doc = await PDFDocument.create();
    for (const pdfBox of ["crop", "trim"] as const) {
      const art = await designArt(doc, { format: "pdf", bytes, pdfBox });
      expect(art).toMatchObject({ w: 300, h: 200 });
    }
  });

  it("measures the TrimBox against the crop box clipped to the page, like the preview", async () => {
    const src = await PDFDocument.create();
    const page = src.addPage([300, 200]);
    page.drawRectangle({ x: 0, y: 0, width: 300, height: 200 });
    // A crop box past the paper and a TrimBox a hair inside it: against
    // the paper (what the preview measures) that's the same edge, so the
    // print file keeps the whole page too.
    page.setCropBox(-20, -20, 340, 240);
    page.setTrimBox(0.25, 0.25, 299.5, 199.5);
    const doc = await PDFDocument.create();
    const art = await designArt(doc, {
      format: "pdf",
      bytes: await src.save(),
      pdfBox: "trim",
    });
    expect(art).toMatchObject({ w: 300, h: 200 });
  });

  it("prints a new upload's crop box past the paper as the paper, like the preview", async () => {
    const src = await PDFDocument.create();
    const page = src.addPage([300, 200]);
    page.drawRectangle({ x: 0, y: 0, width: 300, height: 200 });
    // No TrimBox, a crop box larger than the paper: pdf.js previews only
    // the paper, so new uploads print the paper. Older uploads keep the raw
    // crop box, exactly as they always printed.
    page.setCropBox(-20, -20, 340, 240);
    const bytes = await src.save();
    const doc = await PDFDocument.create();
    expect(
      await designArt(doc, { format: "pdf", bytes, pdfBox: "trim" }),
    ).toMatchObject({ w: 300, h: 200 });
    expect(await designArt(doc, { format: "pdf", bytes })).toMatchObject({
      w: 340,
      h: 240,
    });
  });

  it("knows a page saved turned, so it prints upright", async () => {
    const src = await PDFDocument.create();
    const page = src.addPage([300, 200]);
    page.drawRectangle({ x: 0, y: 0, width: 10, height: 10 });
    page.setRotation(degrees(90));
    const doc = await PDFDocument.create();
    const art = await designArt(doc, {
      format: "pdf",
      bytes: await src.save(),
    });
    expect(art?.turn).toBe(90);
    // Shown turned: 200 wide, 300 tall.
    expect(displayedSize(art!)).toEqual({ w: 200, h: 300 });
  });
});
