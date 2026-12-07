// The planilla print file: an 11 × 17″ PDF with the customer's artwork at
// every label position, the Shark's registration marks and the feed arrow
// (like the AIDCut plugin's .ai, which is a PDF too). The design is embedded
// once and placed N times; PDF and AI designs stay vector.
import {
  PDFDocument,
  StandardFonts,
  clip,
  closePath,
  cmyk,
  concatTransformationMatrix,
  degrees,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  type PDFEmbeddedPage,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { ROUNDED_CORNER_RADIUS_IN } from "@/lib/configurator/options";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignFormat } from "@/lib/design-file/types";
import { MARK, arrowIn, markCentersIn } from "./frame";
import { jpegRotation, type Turn } from "./exif";
export { placeable } from "./placeable";
import type { PrintLayout } from "./line-layout";
import { labelOutline, type Point } from "./outline";

const PT_PER_IN = 72;
const MM = 1 / 25.4;
const BLACK = cmyk(0, 0, 0, 1);
const MAGENTA = cmyk(0, 1, 0, 0);
const GRAY = cmyk(0, 0, 0, 0.45);

export const PLACE_BY_HAND = "Colocar diseño manualmente";

/** A design ready to place: its size as stored, and the turn it's shown with. */
export type Art = (
  { kind: "image"; obj: PDFImage } | { kind: "page"; obj: PDFEmbeddedPage }
) & {
  /** Width and height as stored (before the turn). */
  w: number;
  h: number;
  /** Clockwise turn the preview shows it with (PDF /Rotate, JPEG EXIF). */
  turn: Turn;
};

/** The design's size as the customer saw it (turned). */
export function displayedSize(art: Art): { w: number; h: number } {
  return art.turn === 90 || art.turn === 270
    ? { w: art.h, h: art.w }
    : { w: art.w, h: art.h };
}

const asTurn = (angle: number): Turn => {
  const a = (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
  return a as Turn;
};

/** The design as something drawable; null when it can't be placed. */
export async function designArt(
  doc: PDFDocument,
  design: { format: DesignFormat; bytes: Uint8Array } | null,
): Promise<Art | null> {
  if (!design) return null;
  try {
    switch (design.format) {
      case "png": {
        const img = await doc.embedPng(design.bytes);
        return {
          kind: "image",
          obj: img,
          w: img.width,
          h: img.height,
          turn: 0,
        };
      }
      case "jpg": {
        const img = await doc.embedJpg(design.bytes);
        return {
          kind: "image",
          obj: img,
          w: img.width,
          h: img.height,
          turn: jpegRotation(design.bytes),
        };
      }
      // An AI file saved with PDF content embeds like a PDF: page 1, cut to
      // its crop box and turned by its /Rotate, as the configurator shows it.
      case "pdf":
      case "ai": {
        const src = await PDFDocument.load(design.bytes, {
          ignoreEncryption: true,
        });
        const page = src.getPage(0);
        const box = page.getCropBox();
        const obj = await doc.embedPage(page, {
          left: box.x,
          bottom: box.y,
          right: box.x + box.width,
          top: box.y + box.height,
        });
        return {
          kind: "page",
          obj,
          w: box.width,
          h: box.height,
          turn: asTurn(page.getRotation().angle),
        };
      }
      default:
        return null;
    }
  } catch (error) {
    console.error("print: design could not be embedded:", error);
    return null;
  }
}

/** A closed outline (label inches, y down) as the current clip, y up. */
function clipTo(page: PDFPage, pts: Point[], h: number) {
  const [first, ...rest] = pts;
  page.pushOperators(
    moveTo(first[0], h - first[1]),
    ...rest.map(([x, y]) => lineTo(x, h - y)),
    closePath(),
    clip(),
    endPath(),
  );
}

function drawCovering(
  page: PDFPage,
  art: Art,
  box: { x: number; y: number; w: number; h: number },
) {
  // Like the preview (xMidYMid slice): the design as shown, filling the
  // box, centered.
  const shown = displayedSize(art);
  const scale = Math.max(box.w / shown.w, box.h / shown.h);
  const dw = shown.w * scale;
  const dh = shown.h * scale;
  const left = box.x + (box.w - dw) / 2;
  const bottom = box.y + (box.h - dh) / 2;
  // pdf-lib turns counter-clockwise about (x, y): pick the corner that puts
  // the turned design exactly on [left, left + dw] × [bottom, bottom + dh].
  const origin: Record<Turn, [number, number]> = {
    0: [left, bottom],
    90: [left, bottom + dh],
    180: [left + dw, bottom + dh],
    270: [left + dw, bottom],
  };
  const [x, y] = origin[art.turn];
  const options = {
    x,
    y,
    width: art.w * scale,
    height: art.h * scale,
    rotate: degrees(-art.turn),
  };
  if (art.kind === "image") page.drawImage(art.obj, options);
  else page.drawPage(art.obj, options);
}

function drawPlaceholder(
  page: PDFPage,
  font: PDFFont,
  shape: LabelConfig["shape"],
  w: number,
  h: number,
) {
  const pts = labelOutline(shape, w, h);
  page.drawSvgPath(
    pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + " Z",
    { x: 0, y: h, borderColor: GRAY, borderWidth: 0.01 },
  );
  const size = Math.min(
    0.14,
    (w * 0.8) / font.widthOfTextAtSize(PLACE_BY_HAND, 1),
  );
  page.drawText(PLACE_BY_HAND, {
    x: (w - font.widthOfTextAtSize(PLACE_BY_HAND, size)) / 2,
    y: h / 2 - size / 3,
    size,
    font,
    color: GRAY,
  });
}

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
      drawCovering(page, art, {
        x: box.x,
        y: h - box.y - box.h,
        w: box.w,
        h: box.h,
      });
    } else {
      drawPlaceholder(page, font, shape, w, h);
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
