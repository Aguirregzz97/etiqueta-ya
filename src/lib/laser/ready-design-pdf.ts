// A ready-made design (ready-designs.ts) as a one-page PDF at the label's
// exact size, all vector: what the designer uploads and the print files
// embed, like any customer PDF. pdf-lib, so load it on demand in the
// browser.
import {
  LineCapStyle,
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
} from "pdf-lib";
import type { ReadyDrawing, ReadyFont } from "./ready-designs";

const PT = 72;

const color = (hex: string) =>
  rgb(
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  );

export const PDF_FONTS: Record<ReadyFont, StandardFonts> = {
  sans: StandardFonts.Helvetica,
  sansBold: StandardFonts.HelveticaBold,
  serifItalic: StandardFonts.TimesRomanItalic,
};

export async function readyDesignPdf(
  drawing: ReadyDrawing,
  title: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator("EtiquetaYa");
  const fonts = new Map<ReadyFont, PDFFont>();
  const font = async (f: ReadyFont) => {
    let found = fonts.get(f);
    if (!found) {
      found = await doc.embedFont(PDF_FONTS[f]);
      fonts.set(f, found);
    }
    return found;
  };
  const W = drawing.widthIn * PT;
  const H = drawing.heightIn * PT;
  const page = doc.addPage([W, H]);
  for (const el of drawing.elements) {
    if (el.kind === "text") {
      const f = await font(el.font);
      // Shrink to fit if the real font runs wider than the layout guessed.
      const max = el.maxWidth * PT;
      let size = el.size * PT;
      const natural = f.widthOfTextAtSize(el.text, size);
      if (natural > max) size *= max / natural;
      const width = f.widthOfTextAtSize(el.text, size);
      const x =
        el.x * PT -
        (el.align === "center" ? width / 2 : el.align === "right" ? width : 0);
      page.drawText(el.text, {
        x,
        y: H - el.y * PT,
        size,
        font: f,
        color: color(el.color),
      });
    } else if (el.kind === "line") {
      page.drawLine({
        start: { x: el.x1 * PT, y: H - el.y1 * PT },
        end: { x: el.x2 * PT, y: H - el.y2 * PT },
        thickness: el.width * PT,
        color: color(el.color),
        lineCap: LineCapStyle.Round,
        ...(el.dash ? { dashArray: [el.dash * PT, el.dash * PT] } : {}),
      });
    } else {
      // drawSvgPath flips y and scales the path (and its line width).
      const fill = el.fill && el.fill !== "none" ? color(el.fill) : undefined;
      const stroke = el.stroke ? color(el.stroke) : undefined;
      if (!fill && !stroke) continue;
      page.drawSvgPath(el.d, {
        x: el.x * PT,
        y: H - el.y * PT,
        scale: el.size * PT,
        color: fill,
        borderColor: stroke,
        borderWidth: stroke ? (el.strokeWidth ?? 0.04) : undefined,
        borderLineCap: stroke ? LineCapStyle.Round : undefined,
      });
    }
  }
  return doc.save();
}
