// How an uploaded design relates to a laser label's shape: proportions,
// the best-matching format, and plain-language messages. Pure.
import type { DesignAsset } from "@/lib/design-file/types";
import { LASER_FORMATS, type LaserFormat, type LaserFormatId } from "./formats";

export type FitMode = "contain" | "cover";

/** A design "fits" a label within 3% of its aspect ratio. */
export const MATCH_TOLERANCE = Math.log(1.03);

export function ratioMismatch(designRatio: number, labelRatio: number) {
  return Math.abs(Math.log(designRatio / labelRatio));
}

export function matchesRatio(designRatio: number, labelRatio: number) {
  return ratioMismatch(designRatio, labelRatio) <= MATCH_TOLERANCE + 1e-12;
}

const labelRatio = (f: LaserFormat) => f.labelWidthIn / f.labelHeightIn;

/** Filling the label may trim at most this off each side (1 mm). */
export const MAX_FILL_TRIM_IN = 1 / 25.4;

/** How much filling a format's label ("cover") trims off each long side, in. */
export function fillTrimIn(designRatio: number, format: LaserFormat): number {
  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  return designRatio > w / h
    ? (h * designRatio - w) / 2
    : (w / designRatio - h) / 2;
}

/**
 * The design has the label's shape: within 3% of its proportion, and close
 * enough in size that filling it trims at most MAX_FILL_TRIM_IN off a side.
 * On a big label 3% is several millimetres, so it counts as a different
 * shape there and the customer is asked.
 */
export function fitsFormat(designRatio: number, format: LaserFormat): boolean {
  return (
    matchesRatio(designRatio, labelRatio(format)) &&
    fillTrimIn(designRatio, format) <= MAX_FILL_TRIM_IN + 1e-12
  );
}

export function bestFormatId(
  designRatio: number,
  formats: readonly LaserFormat[] = LASER_FORMATS,
): LaserFormatId {
  let best = formats[0];
  for (const f of formats) {
    if (
      ratioMismatch(designRatio, labelRatio(f)) <
      ratioMismatch(designRatio, labelRatio(best)) - 1e-12
    ) {
      best = f;
    }
  }
  return best.id;
}

export type FitBadge = "perfect" | "closest" | "bordes" | "recorte";

export const FIT_BADGE_TEXT: Record<FitBadge, string> = {
  perfect: "✓ Cabe perfecto",
  closest: "La más parecida",
  bordes: "Quedan bordes",
  recorte: "Se recorta",
};

export function fitBadge(
  designRatio: number,
  format: LaserFormat,
  fit: FitMode,
  bestId: LaserFormatId,
): FitBadge {
  if (fitsFormat(designRatio, format)) return "perfect";
  if (format.id === bestId) return "closest";
  return fit === "contain" ? "bordes" : "recorte";
}

/** How the design differs from the label; null when it has the label's shape. */
export function fitDirection(
  designRatio: number,
  format: LaserFormat,
): "wider" | "taller" | null {
  if (fitsFormat(designRatio, format)) return null;
  return designRatio > labelRatio(format) ? "wider" : "taller";
}

/**
 * How the design actually sits in a format's label. When it has the label's
 * shape ("Cabe perfecto", `fitsFormat`) no question is asked and it fills
 * the label ("cover"), trimming at most 1 mm a side: shrunk to show whole,
 * it would leave a thin white line on two sides (a 1.3% difference is
 * ~0.17 mm on a 1″ label), visible on any colored background, and the
 * bleed can't cover it.
 * A different shape uses the customer's choice; a design that can't be
 * measured shows whole.
 */
export function effectiveFit(
  designRatio: number | null,
  format: LaserFormat,
  choice: FitMode,
): FitMode {
  if (designRatio === null) return "contain";
  return fitDirection(designRatio, format) ? choice : "cover";
}

/** Width ÷ height of a loaded design; null when it can't be measured. */
export function designRatioOf(asset: DesignAsset): number | null {
  if (asset.kind !== "image" || asset.sizeUnknown) return null;
  // PDFs know their page size exactly; the rendered pixels are rounded.
  const size = asset.physicalSizeIn;
  if (size && size.width > 0 && size.height > 0)
    return size.width / size.height;
  if (asset.heightPx <= 0) return null;
  return asset.widthPx / asset.heightPx;
}
