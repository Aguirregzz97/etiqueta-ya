// The planilla print file: an 11 × 17″ PDF with the customer's artwork at
// every label position, the Shark's registration marks and the feed arrow
// (like the AIDCut plugin's .ai, which is a PDF too). The design is embedded
// once and placed N times; PDF and AI designs stay vector.
import {
  PDFDocument,
  StandardFonts,
  cmyk,
  concatTransformationMatrix,
  popGraphicsState,
  pushGraphicsState,
} from "pdf-lib";
import { ROUNDED_CORNER_RADIUS_IN } from "@/lib/configurator/options";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignFormat } from "@/lib/design-file/types";
import { MARK, arrowIn, markCentersIn } from "./frame";
import { clipTo, designArt, drawFitted, drawPlaceholder } from "./design-art";
export { placeable } from "./placeable";
export {
  PLACE_BY_HAND,
  designArt,
  displayedSize,
  type Art,
} from "./design-art";
import type { PrintLayout } from "./line-layout";
import { labelOutline, type Point } from "./outline";

const PT_PER_IN = 72;
const MM = 1 / 25.4;
const BLACK = cmyk(0, 0, 0, 1);
const MAGENTA = cmyk(0, 1, 0, 0);

export async function buildPlanillaPdf({
  layout,
  config,
  bleedIn,
  design,
}: {
  layout: PrintLayout;
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn" | "marginIn">;
  /** Artwork past the cut line, when the label has no margin. */
  bleedIn: number;
  design: { format: DesignFormat; bytes: Uint8Array } | null;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Planilla");
  doc.setCreator("EtiquetaYa");
  const pageW = layout.page.width;
  const pageH = layout.page.height;
  const page = doc.addPage([pageW * PT_PER_IN, pageH * PT_PER_IN]);
  const art = await designArt(doc, design);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const { shape, widthIn: w, heightIn: h, marginIn: m } = config;
  // With a margin the label's edge is unprinted: nothing to bleed.
  const bleed = m > 0 ? 0 : bleedIn;
  const clipPts =
    m > 0
      ? labelOutline(
          shape,
          w - 2 * m,
          h - 2 * m,
          0,
          undefined,
          Math.max(0, ROUNDED_CORNER_RADIUS_IN - m),
        ).map(([x, y]): Point => [x + m, y + m])
      : labelOutline(shape, w, h, bleed);
  const box =
    m > 0
      ? { x: m, y: m, w: w - 2 * m, h: h - 2 * m }
      : { x: -bleed, y: -bleed, w: w + 2 * bleed, h: h + 2 * bleed };

  for (const p of layout.placements) {
    const left = layout.origin.ox + p.x;
    const top = layout.origin.oy + p.y;
    // Label space: inches, origin at the label's bottom-left, y up. A turned
    // label is rotated 90° clockwise into its footprint (as in the preview).
    const ctm = p.rotated
      ? [
          0,
          -PT_PER_IN,
          PT_PER_IN,
          0,
          left * PT_PER_IN,
          (pageH - top) * PT_PER_IN,
        ]
      : [
          PT_PER_IN,
          0,
          0,
          PT_PER_IN,
          left * PT_PER_IN,
          (pageH - top - h) * PT_PER_IN,
        ];
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        ctm[0],
        ctm[1],
        ctm[2],
        ctm[3],
        ctm[4],
        ctm[5],
      ),
    );
    if (art) {
      clipTo(page, clipPts, h);
      drawFitted(page, art, {
        x: box.x,
        y: h - box.y - box.h,
        w: box.w,
        h: box.h,
      });
    } else {
      drawPlaceholder(page, font, labelOutline(shape, w, h), w, h);
    }
    page.pushOperators(popGraphicsState());
  }

  // Registration marks.
  const r = (MARK.diameterMm / 2) * MM * PT_PER_IN;
  for (const [x, y] of markCentersIn(layout.orientation)) {
    page.drawCircle({
      x: x * PT_PER_IN,
      y: (pageH - y) * PT_PER_IN,
      size: r,
      color: BLACK,
    });
  }

  // Feed arrow: a shaft and a filled head (page points, y down for SVG).
  const { tail, head } = arrowIn(layout.orientation);
  const pt = ([x, y]: [number, number]) => [x * PT_PER_IN, y * PT_PER_IN];
  const [tx, ty] = pt(tail);
  const [hx, hy] = pt(head);
  const len = Math.hypot(hx - tx, hy - ty);
  const ux = (hx - tx) / len;
  const uy = (hy - ty) / len;
  const headLen = 3.5 * MM * PT_PER_IN;
  const headHalf = 1.6 * MM * PT_PER_IN;
  const bx = hx - ux * headLen;
  const by = hy - uy * headLen;
  const svg = { x: 0, y: pageH * PT_PER_IN };
  page.drawSvgPath(`M${tx} ${ty} L${bx} ${by}`, {
    ...svg,
    borderColor: MAGENTA,
    borderWidth: 0.6 * MM * PT_PER_IN,
  });
  page.drawSvgPath(
    `M${hx} ${hy} L${bx - uy * headHalf} ${by + ux * headHalf} L${bx + uy * headHalf} ${by - ux * headHalf} Z`,
    { ...svg, color: MAGENTA },
  );

  return doc.save();
}
