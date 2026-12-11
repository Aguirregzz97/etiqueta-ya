// The laser label print file: one US Letter page with the customer's design
// in every label of the chosen format, placed as the preview showed it, to
// print on the pre-cut sheets. No marks or cut file: the sheet is already
// die-cut. The design is embedded once and placed N times.
import {
  PDFDocument,
  PrintScaling,
  StandardFonts,
  clip,
  concatTransformationMatrix,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
} from "pdf-lib";
import type { DesignFormat } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import { LETTER_IN, type LaserFormat } from "@/lib/laser/formats";
import {
  clipTo,
  designArt,
  drawFitted,
  drawInRect,
  drawPlaceholder,
} from "./design-art";
import { labelOutline } from "./outline";
import {
  NO_ADJUST,
  adjustedLabels,
  bleedPieces,
  type SheetAdjust,
} from "./sheet-adjust";

const PT_PER_IN = 72;

export async function buildLaserSheetPdf({
  format,
  fit,
  design,
  adjust = NO_ADJUST,
}: {
  /** The format with the line's layout (margins and gaps). */
  format: LaserFormat;
  fit: FitMode;
  design: { format: DesignFormat; bytes: Uint8Array } | null;
  /** Staff's correction for the printer (moves and bleed); none by default. */
  adjust?: SheetAdjust;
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

  for (const l of adjustedLabels(format, adjust)) {
    // Label space: inches, origin at the label's bottom-left, y up.
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        PT_PER_IN,
        0,
        0,
        PT_PER_IN,
        l.x * PT_PER_IN,
        (LETTER_IN.height - l.y - h) * PT_PER_IN,
      ),
    );
    if (art) {
      const { left, top, right, bottom } = l.reach;
      // With a bleed, the clip is the label grown by its reach on each side
      // (rounded corners grow with it); without, the label itself.
      const clipOutline =
        left || top || right || bottom
          ? reachOutline(w, h, l.reach, format.cornerRadiusIn)
          : outline;
      clipTo(page, clipOutline, h);
      // The design as it is; then the bleed stretches its edges past the
      // cut (label space here is y up: the bottom is the low side).
      const placed = drawFitted(page, art, { x: 0, y: 0, w, h }, fit);
      for (const piece of bleedPieces(placed, w, h, {
        lowX: left,
        highX: right,
        lowY: bottom,
        highY: top,
      })) {
        const c = piece.clip;
        page.pushOperators(
          pushGraphicsState(),
          rectangle(c.x, c.y, c.w, c.h),
          clip(),
          endPath(),
        );
        drawInRect(page, art, piece.target);
        page.pushOperators(popGraphicsState());
      }
    } else {
      drawPlaceholder(page, font, outline, w, h);
    }
    page.pushOperators(popGraphicsState());
  }
  return doc.save();
}

/**
 * The label grown by `reach` on each side, in label inches (y down, origin
 * at the label's top-left, as `clipTo` takes them).
 */
function reachOutline(
  w: number,
  h: number,
  reach: { left: number; top: number; right: number; bottom: number },
  cornerRadiusIn: number,
) {
  const grownW = w + reach.left + reach.right;
  const grownH = h + reach.top + reach.bottom;
  const radius =
    cornerRadiusIn > 0
      ? cornerRadiusIn +
        Math.min(reach.left, reach.top, reach.right, reach.bottom)
      : 0;
  const pts =
    radius > 0
      ? labelOutline("rounded", grownW, grownH, 0, undefined, radius)
      : labelOutline("rectangle", grownW, grownH);
  return pts.map(
    ([x, y]) => [x - reach.left, y - reach.top] as [number, number],
  );
}
