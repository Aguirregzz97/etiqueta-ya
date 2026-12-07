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
  if (matchesRatio(designRatio, labelRatio(format))) return "perfect";
  if (format.id === bestId) return "closest";
  return fit === "contain" ? "bordes" : "recorte";
}

/** How the design differs from the label; null when it has the label's shape. */
export function fitDirection(
  designRatio: number,
  format: LaserFormat,
): "wider" | "taller" | null {
  const label = labelRatio(format);
  if (matchesRatio(designRatio, label)) return null;
  return designRatio > label ? "wider" : "taller";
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
