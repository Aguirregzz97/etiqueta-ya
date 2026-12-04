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

/** "3 : 2" when small whole numbers are exact, else "2.63 : 1". */
export function formatRatio(widthIn: number, heightIn: number): string {
  const r = widthIn / heightIn;
  for (let b = 1; b <= 4; b++) {
    const a = r * b;
    if (Math.abs(a - Math.round(a)) < 1e-9 && Math.round(a) <= 12) {
      return `${Math.round(a)} : ${b}`;
    }
  }
  return `${Number(r.toFixed(2))} : 1`;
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

export type FitBadge = "best" | "bordes" | "recorte";

export const FIT_BADGE_TEXT: Record<FitBadge, string> = {
  best: "✓ Encaja mejor",
  bordes: "Quedan bordes",
  recorte: "Se recorta",
};

export function fitBadge(
  designRatio: number,
  format: LaserFormat,
  fit: FitMode,
  bestId: LaserFormatId,
): FitBadge | null {
  if (format.id === bestId) return "best";
  if (matchesRatio(designRatio, labelRatio(format))) return null;
  return fit === "contain" ? "bordes" : "recorte";
}

export function fitSentence(
  designRatio: number,
  format: LaserFormat,
  fit: FitMode,
): string {
  const label = labelRatio(format);
  if (matchesRatio(designRatio, label)) {
    return "✓ Tu diseño tiene la proporción correcta.";
  }
  const wider = designRatio > label;
  const subject = matchesRatio(designRatio, 1)
    ? "Tu archivo es cuadrado"
    : wider
      ? "Tu diseño es más ancho que la etiqueta"
      : "Tu diseño es más alto que la etiqueta";
  const effect =
    fit === "contain"
      ? wider
        ? "quedarán bordes arriba y abajo"
        : "quedarán bordes a los lados"
      : wider
        ? "se recortarán los lados"
        : "se recortará arriba y abajo";
  return `${subject}: ${effect}.`;
}

export type DesignShape = "square" | "wide" | "tall";

export function designShape(ratio: number): DesignShape {
  if (matchesRatio(ratio, 1)) return "square";
  return ratio > 1 ? "wide" : "tall";
}

/** A ratio within 1% of a small whole-number one reads as that one. */
const SIMPLE_TOLERANCE = Math.log(1.01);

/**
 * The design's proportion, written to compare with the cards: a design that
 * matches a format reads exactly like that format's "Diseño ideal"; others
 * read as "2 : 3" when close to a simple ratio, else "1.78 : 1" / "1 : 1.42".
 */
export function designRatioText(
  designRatio: number,
  formats: readonly LaserFormat[] = LASER_FORMATS,
): string {
  const matching = formats
    .filter((f) => matchesRatio(designRatio, labelRatio(f)))
    .sort(
      (a, b) =>
        ratioMismatch(designRatio, labelRatio(a)) -
        ratioMismatch(designRatio, labelRatio(b)),
    )[0];
  if (matching)
    return formatRatio(matching.labelWidthIn, matching.labelHeightIn);
  for (let b = 1; b <= 10; b++) {
    const a = Math.round(designRatio * b);
    if (
      a >= 1 &&
      a <= 10 &&
      ratioMismatch(designRatio, a / b) <= SIMPLE_TOLERANCE
    ) {
      return `${a} : ${b}`;
    }
  }
  return designRatio >= 1
    ? `${Number(designRatio.toFixed(2))} : 1`
    : `1 : ${Number((1 / designRatio).toFixed(2))}`;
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
