// The laser label print file: one US Letter page with the customer's design
// in every label of the chosen format, placed as the preview showed it, to
// print on the pre-cut sheets. No marks or cut file: the sheet is already
// die-cut. The design is embedded once and placed N times.
import {
  PDFDocument,
  PrintScaling,
  StandardFonts,
  concatTransformationMatrix,
  popGraphicsState,
  pushGraphicsState,
} from "pdf-lib";
import type { DesignFormat } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";
import { clipTo, designArt, drawFitted, drawPlaceholder } from "./design-art";
import { labelOutline } from "./outline";

const PT_PER_IN = 72;

export async function buildLaserSheetPdf({
  format,
  fit,
  design,
}: {
  /** The format with the line's layout (margins and gaps). */
  format: LaserFormat;
  fit: FitMode;
  design: { format: DesignFormat; bytes: Uint8Array } | null;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Hoja de etiquetas");
  doc.setCreator("EtiquetaYa");
  // Printed "fit to page" the labels drift off the die-cut sheet: ask
  // viewers to print at actual size.
  doc.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const page = doc.addPage([
    LETTER_IN.width * PT_PER_IN,
    LETTER_IN.height * PT_PER_IN,
  ]);
  const art = await designArt(doc, design);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  // The label's own corners, as the preview clips them.
  const outline =
    format.cornerRadiusIn > 0
      ? labelOutline("rounded", w, h, 0, undefined, format.cornerRadiusIn)
      : labelOutline("rectangle", w, h);

  for (const r of labelRects(format)) {
    // Label space: inches, origin at the label's bottom-left, y up.
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        PT_PER_IN,
        0,
        0,
        PT_PER_IN,
        r.x * PT_PER_IN,
        (LETTER_IN.height - r.y - h) * PT_PER_IN,
      ),
    );
    if (art) {
      clipTo(page, outline, h);
      drawFitted(page, art, { x: 0, y: 0, w, h }, fit);
    } else {
      drawPlaceholder(page, font, outline, w, h);
    }
    page.pushOperators(popGraphicsState());
  }
  return doc.save();
}
