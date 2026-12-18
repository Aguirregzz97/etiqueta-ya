// Placing a customer's design in a print file (pdf-lib), shared by the
// digital planilla and the laser sheet: embedding it as the preview shows it
// (PDF/AI crop box and /Rotate, JPEG EXIF), clipping, fitting, and the
// placeholder for designs that can't be placed.
import {
  PDFDocument,
  PDFName,
  clip,
  clipEvenOdd,
  closePath,
  cmyk,
  degrees,
  endPath,
  lineTo,
  moveTo,
  type PDFEmbeddedPage,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import {
  designRect,
  visibleCrop,
  type PdfBox,
  type PdfRect,
} from "@/lib/design-file/pdf-box";
import type { DesignFormat } from "@/lib/design-file/types";
import { jpegRotation, type Turn } from "./exif";
import type { Point } from "./outline";
import { fitRect, type Rect } from "./sheet-adjust";

const GRAY = cmyk(0, 0, 0, 0.45);

export const PLACE_BY_HAND = "Colocar diseño manualmente";

/** A design file's bytes, and how a PDF/AI is read (absent: crop box). */
export interface DesignBytes {
  format: DesignFormat;
  bytes: Uint8Array;
  pdfBox?: PdfBox;
}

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

/** The page's own TrimBox; null when it has none or it's malformed. */
function trimBoxOf(page: PDFPage): PdfRect | null {
  // getTrimBox() falls back to the crop box: only a real TrimBox counts.
  if (!page.node.get(PDFName.of("TrimBox"))) return null;
  try {
    return page.getTrimBox();
  } catch {
    return null;
  }
}

/** The design as something drawable; null when it can't be placed. */
export async function designArt(
  doc: PDFDocument,
  design: DesignBytes | null,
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
      // its crop box (or TrimBox, pdf-box.ts) and turned by its /Rotate, as
      // the configurator shows it.
      case "pdf":
      case "ai": {
        const src = await PDFDocument.load(design.bytes, {
          ignoreEncryption: true,
        });
        const page = src.getPage(0);
        // Older uploads: the raw crop box, exactly as before. New ones: the
        // TrimBox rule against the crop box as the preview measured it.
        const box =
          design.pdfBox === "trim"
            ? designRect(
                visibleCrop(page.getCropBox(), page.getMediaBox()),
                trimBoxOf(page),
                "trim",
              )
            : page.getCropBox();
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
export function clipTo(page: PDFPage, pts: Point[], h: number) {
  const [first, ...rest] = pts;
  page.pushOperators(
    moveTo(first[0], h - first[1]),
    ...rest.map(([x, y]) => lineTo(x, h - y)),
    closePath(),
    clip(),
    endPath(),
  );
}

/**
 * The band between two closed outlines (label inches, y down) as the
 * current clip, y up: inside `outer` and outside `inner` (even-odd).
 */
export function clipRing(
  page: PDFPage,
  outer: Point[],
  inner: Point[],
  h: number,
) {
  const sub = ([first, ...rest]: Point[]) => [
    moveTo(first[0], h - first[1]),
    ...rest.map(([x, y]) => lineTo(x, h - y)),
    closePath(),
  ];
  page.pushOperators(...sub(outer), ...sub(inner), clipEvenOdd(), endPath());
}

/**
 * The design as the customer saw it, centered in the box: "cover" fills it
 * (xMidYMid slice), "contain" shows it whole (xMidYMid meet). Returns where
 * it went.
 */
export function drawFitted(
  page: PDFPage,
  art: Art,
  box: { x: number; y: number; w: number; h: number },
  fit: "cover" | "contain" = "cover",
): Rect {
  const rect = fitRect(displayedSize(art), box, fit);
  drawInRect(page, art, rect);
  return rect;
}

/**
 * The design (as shown, turned) filling a rectangle exactly, stretched if
 * the rectangle's proportion differs (the bleed stretches its edges).
 */
export function drawInRect(page: PDFPage, art: Art, rect: Rect) {
  const shown = displayedSize(art);
  const sx = rect.w / shown.w;
  const sy = rect.h / shown.h;
  const { x: left, y: bottom, w: dw, h: dh } = rect;
  // pdf-lib turns counter-clockwise about (x, y): pick the corner that puts
  // the turned design exactly on [left, left + dw] × [bottom, bottom + dh].
  const origin: Record<Turn, [number, number]> = {
    0: [left, bottom],
    90: [left, bottom + dh],
    180: [left + dw, bottom + dh],
    270: [left + dw, bottom],
  };
  const [x, y] = origin[art.turn];
  // Stored width runs along the shown height when turned a quarter.
  const quarter = art.turn === 90 || art.turn === 270;
  const options = {
    x,
    y,
    width: art.w * (quarter ? sy : sx),
    height: art.h * (quarter ? sx : sy),
    rotate: degrees(-art.turn),
  };
  if (art.kind === "image") page.drawImage(art.obj, options);
  else page.drawPage(art.obj, options);
}

/** A thin outline (label inches, y down) and "Colocar diseño manualmente". */
export function drawPlaceholder(
  page: PDFPage,
  font: PDFFont,
  pts: Point[],
  w: number,
  h: number,
) {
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
