import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { LASER_FORMATS, LETTER_IN, findLaserFormat } from "@/lib/laser/formats";
import { buildLaserSheetPdf } from "./laser-sheet-pdf";
import { labelOutline, reachOutline } from "./outline";
import { MAX_BLEED_MM, NO_ADJUST, adjustedLabels } from "./sheet-adjust";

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

  it("bleeds every format inside the paper and its half of each gap, with a closed outline", () => {
    // Twice the area of a closed polyline; its sign is the winding.
    const area2 = (pts: [number, number][]) =>
      pts
        .slice(1)
        .reduce((s, [x, y], i) => s + pts[i][0] * y - x * pts[i][1], 0);
    for (const f of LASER_FORMATS) {
      const w = f.labelWidthIn;
      const h = f.labelHeightIn;
      const own =
        f.cornerRadiusIn > 0
          ? labelOutline("rounded", w, h, 0, undefined, f.cornerRadiusIn)
          : labelOutline("rectangle", w, h);
      const labels = adjustedLabels(f, {
        ...NO_ADJUST,
        bleedMm: MAX_BLEED_MM,
      });
      labels.forEach((l, i) => {
        const pts = reachOutline(w, h, l.reach, f.cornerRadiusIn);
        expect(pts[0]).toEqual(pts.at(-1));
        // Same winding as the label itself, so the clip fills its inside.
        expect(Math.sign(area2(pts))).toBe(Math.sign(area2(own)));
        const col = i % f.cols;
        const row = Math.floor(i / f.cols);
        for (const [px, py] of pts) {
          const x = l.x + px;
          const y = l.y + py;
          const eps = 1e-9;
          expect(x).toBeGreaterThanOrEqual(-eps);
          expect(y).toBeGreaterThanOrEqual(-eps);
          expect(x).toBeLessThanOrEqual(LETTER_IN.width + eps);
          expect(y).toBeLessThanOrEqual(LETTER_IN.height + eps);
          // Never past the middle of the gap toward a neighbor.
          if (col > 0) expect(px).toBeGreaterThanOrEqual(-f.gapXIn / 2 - eps);
          if (col < f.cols - 1)
            expect(px).toBeLessThanOrEqual(w + f.gapXIn / 2 + eps);
          if (row > 0) expect(py).toBeGreaterThanOrEqual(-f.gapYIn / 2 - eps);
          if (row < f.rows - 1)
            expect(py).toBeLessThanOrEqual(h + f.gapYIn / 2 + eps);
        }
      });
    }
  });

  it("builds a bled sheet for a rounded format", async () => {
    const bytes = await buildLaserSheetPdf({
      format,
      fit: "cover",
      design: { format: "png", bytes: PNG },
      adjust: { ...NO_ADJUST, bleedMm: MAX_BLEED_MM },
    });
    expect(format.cornerRadiusIn).toBeGreaterThan(0);
    expect((await read(bytes)).placements).toBeGreaterThan(30);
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
