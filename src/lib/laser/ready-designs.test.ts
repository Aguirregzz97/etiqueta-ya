import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { readyDesignPdf } from "./ready-design-pdf";
import {
  READY_DESIGNS,
  drawReady,
  estimateWidth,
  formatSize,
  readyFormatFor,
} from "./ready-designs";

const PT = 72;

describe("READY_DESIGNS", () => {
  it("has the thirteen designs, each with formats", () => {
    expect(READY_DESIGNS).toHaveLength(13);
    expect(new Set(READY_DESIGNS.map((d) => d.id)).size).toBe(13);
    for (const d of READY_DESIGNS) expect(d.formats.length).toBeGreaterThan(0);
  });

  it("keeps everything inside the label, clear of the edge", async () => {
    const doc = await PDFDocument.create();
    const fonts = {
      sans: await doc.embedFont(StandardFonts.Helvetica),
      sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
      serifItalic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    };
    for (const design of READY_DESIGNS) {
      for (const formatId of design.formats) {
        const drawing = drawReady(design, formatId);
        const { w, h } = formatSize(formatId);
        const edge = 0.08; // the printer can shift about 1 mm
        const where = `${design.id} in ${formatId}`;
        expect(
          drawing.elements.some((el) => el.kind === "text"),
          where,
        ).toBe(true);
        for (const el of drawing.elements) {
          if (el.kind === "text") {
            // The estimate is never narrower than the real font, so the
            // layout's fit holds: no shrinking needed in the PDF.
            const real =
              fonts[el.font].widthOfTextAtSize(el.text, el.size * PT) / PT;
            expect(real, `${where}: "${el.text}" estimate`).toBeLessThanOrEqual(
              estimateWidth(el.text, el.size, el.font) + 1e-9,
            );
            expect(real, `${where}: "${el.text}" width`).toBeLessThanOrEqual(
              el.maxWidth + 1e-9,
            );
            const left =
              el.align === "left"
                ? el.x
                : el.align === "center"
                  ? el.x - real / 2
                  : el.x - real;
            expect(left, `${where}: "${el.text}" left`).toBeGreaterThanOrEqual(
              edge - 1e-9,
            );
            expect(
              left + real,
              `${where}: "${el.text}" right`,
            ).toBeLessThanOrEqual(w - edge + 1e-9);
            expect(
              el.y - el.size * 0.75,
              `${where}: "${el.text}" top`,
            ).toBeGreaterThanOrEqual(edge - 1e-9);
            expect(
              el.y + el.size * 0.22,
              `${where}: "${el.text}" bottom`,
            ).toBeLessThanOrEqual(h - edge + 1e-9);
            // Legible: at least 5 pt.
            expect(
              el.size * PT,
              `${where}: "${el.text}" size`,
            ).toBeGreaterThanOrEqual(5);
          } else if (el.kind === "line") {
            for (const x of [el.x1, el.x2]) {
              expect(x, where).toBeGreaterThanOrEqual(edge - 1e-9);
              expect(x, where).toBeLessThanOrEqual(w - edge + 1e-9);
            }
            expect(el.y1, where).toBeLessThanOrEqual(h - edge + 1e-9);
          } else {
            expect(el.x, where).toBeGreaterThanOrEqual(edge - 1e-9);
            expect(el.y, where).toBeGreaterThanOrEqual(edge - 1e-9);
            expect(el.x + el.size, where).toBeLessThanOrEqual(w - edge + 1e-9);
            expect(el.y + el.size, where).toBeLessThanOrEqual(h - edge + 1e-9);
          }
        }
      }
    }
  });

  it("makes a one-page PDF at the label's exact size", async () => {
    for (const design of READY_DESIGNS) {
      for (const formatId of design.formats) {
        const bytes = await readyDesignPdf(
          drawReady(design, formatId),
          design.name,
        );
        const doc = await PDFDocument.load(bytes);
        const { w, h } = formatSize(formatId);
        expect(doc.getPageCount()).toBe(1);
        const size = doc.getPage(0).getSize();
        expect(size.width).toBeCloseTo(w * PT, 3);
        expect(size.height).toBeCloseTo(h * PT, 3);
        // The print files embed it as a vector page (design-art.ts).
        const sheet = await PDFDocument.create();
        const [page] = await sheet.embedPdf(bytes);
        expect(page.width).toBeCloseTo(w * PT, 3);
      }
    }
  });

  it("centers the text where there's no icon beside it", () => {
    for (const design of READY_DESIGNS) {
      for (const formatId of design.formats) {
        const els = drawReady(design, formatId).elements;
        const hasIcon = els.some((el) => el.kind === "icon");
        const titles = els.filter(
          (el) => el.kind === "text" && el.font !== "sans",
        );
        if (!hasIcon) {
          for (const t of titles) {
            expect(
              t.kind === "text" && t.align,
              `${design.id} in ${formatId}`,
            ).toBe("center");
          }
        }
      }
    }
  });

  it("draws in the current format when it suits, else the design's first", () => {
    const fragil = READY_DESIGNS.find((d) => d.id === "fragil")!;
    expect(readyFormatFor(fragil, "2")).toBe("2");
    expect(readyFormatFor(fragil, "84")).toBe("30");
  });
});
