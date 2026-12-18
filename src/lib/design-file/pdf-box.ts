// Which part of a PDF/AI page is the design. Exports with bleed (CorelDRAW,
// Illustrator, InDesign) make the page bigger than the label and record the
// label's own edges as the TrimBox; the area outside it is often left
// empty, and printed it becomes a white border. Uploads from Dec 2026 on use
// the TrimBox ("trim", stored on design_file.pdf_box); older uploads keep
// the whole crop box so their files print exactly as before. Shared by the
// browser preview (load-pdf.ts) and the print files (design-art.ts). Pure.

export type PdfBox = "crop" | "trim";

/** A PDF rectangle in points: lower-left corner and size. */
export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Trim edges closer than this to the crop box are the same edge (points). */
const SAME_EDGE_PT = 0.5;
/** A TrimBox smaller than this share of the page is treated as a mistake. */
const MIN_SHARE = 0.5;
/** Nor smaller than this (points; 1/8 in). */
const MIN_SIDE_PT = 9;

/**
 * The page rectangle that is the design: the TrimBox when `mode` is "trim"
 * and the TrimBox is a plausible label inside the crop box, else the crop
 * box itself.
 */
export function designRect(
  crop: PdfRect,
  trim: PdfRect | null | undefined,
  mode: PdfBox,
): PdfRect {
  if (mode !== "trim" || !trim) return crop;
  const left = Math.max(crop.x, Math.min(trim.x, trim.x + trim.width));
  const right = Math.min(
    crop.x + crop.width,
    Math.max(trim.x, trim.x + trim.width),
  );
  const bottom = Math.max(crop.y, Math.min(trim.y, trim.y + trim.height));
  const top = Math.min(
    crop.y + crop.height,
    Math.max(trim.y, trim.y + trim.height),
  );
  const width = right - left;
  const height = top - bottom;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < Math.max(MIN_SIDE_PT, crop.width * MIN_SHARE) ||
    height < Math.max(MIN_SIDE_PT, crop.height * MIN_SHARE)
  ) {
    return crop;
  }
  const inset = Math.max(
    left - crop.x,
    crop.x + crop.width - right,
    bottom - crop.y,
    crop.y + crop.height - top,
  );
  if (inset < SAME_EDGE_PT) return crop;
  return { x: left, y: bottom, width, height };
}

/**
 * The crop box as viewers (and pdf.js's page.view) show it: clipped to the
 * media box, or the media box when they don't overlap. The preview measures
 * the TrimBox against this, so the print files must too.
 */
export function visibleCrop(rawCrop: PdfRect, rawMedia: PdfRect): PdfRect {
  // pdf-lib keeps a box's corners as written ([x2 y2 x1 y1] gives a
  // negative size); pdf.js puts them in order, so do the same.
  const crop = ordered(rawCrop);
  const media = ordered(rawMedia);
  const left = Math.max(crop.x, media.x);
  const bottom = Math.max(crop.y, media.y);
  const right = Math.min(crop.x + crop.width, media.x + media.width);
  const top = Math.min(crop.y + crop.height, media.y + media.height);
  return right > left && top > bottom
    ? { x: left, y: bottom, width: right - left, height: top - bottom }
    : media;
}

/** The same rectangle with a positive width and height. */
function ordered(r: PdfRect): PdfRect {
  return {
    x: Math.min(r.x, r.x + r.width),
    y: Math.min(r.y, r.y + r.height),
    width: Math.abs(r.width),
    height: Math.abs(r.height),
  };
}

/** Response header of /api/design-files/[id] that says how to read the file. */
export const PDF_BOX_HEADER = "X-Pdf-Box";

/** A stored value (design_file.pdf_box, the header) as a box; else crop. */
export function asPdfBox(value: string | null | undefined): PdfBox {
  return value === "trim" ? "trim" : "crop";
}
