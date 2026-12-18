// Staff's per-order print correction for a laser sheet: move the whole
// print right/left and down/up, and bleed the design past the die cut, for a
// printer that doesn't land exactly on the sheet. The geometry is pure and
// shared by the sheet PDF and the admin's live preview, so what staff see is
// what prints. Each saved correction is a numbered version of the line's
// sheet (Original → Ajuste 1 → Ajuste 2…).
import { z } from "zod";
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";

export const MM_PER_IN = 25.4;

/** Limits: a printer that's off by more needs fixing, not a file. */
export const MAX_OFFSET_MM = 5;
export const MAX_BLEED_MM = 2;
export const ADJUST_STEP_MM = 0.25;

export interface SheetAdjust {
  /** Positive moves the print right. */
  offsetXMm: number;
  /** Positive moves the print down. */
  offsetYMm: number;
  /** How far past the die cut the design reaches. */
  bleedMm: number;
}

export const NO_ADJUST: SheetAdjust = {
  offsetXMm: 0,
  offsetYMm: 0,
  bleedMm: 0,
};

/** Hundredths of a millimeter, so typed values stay as typed. */
const mm = (min: number, max: number) =>
  z
    .number()
    .finite()
    .min(min)
    .max(max)
    .transform((v) => Math.round(v * 100) / 100);

export const sheetAdjustSchema = z.object({
  offsetXMm: mm(-MAX_OFFSET_MM, MAX_OFFSET_MM),
  offsetYMm: mm(-MAX_OFFSET_MM, MAX_OFFSET_MM),
  bleedMm: mm(0, MAX_BLEED_MM),
});

export const MAX_ADJUST_NOTE = 120;

/**
 * A gap under one adjustment step (0.25 mm) leaves no room to bleed into
 * (half of it toward each label): those labels count as touching.
 */
function isTouchingGap(gapIn: number): boolean {
  return gapIn < ADJUST_STEP_MM / MM_PER_IN;
}

/** A label's place on the adjusted sheet, in inches (y down). */
export interface AdjustedLabel {
  /** Where the label's print starts (the die cut moved by the offset). */
  x: number;
  y: number;
  /**
   * How far the print may reach past each side of the label: the bleed,
   * but only half of a gap toward a neighbor (they'd print over each other)
   * and never past the paper.
   */
  reach: { left: number; top: number; right: number; bottom: number };
}

/**
 * Every label of the format with the adjustment applied, row by row. The
 * design keeps its size; the bleed only extends its edges (`bleedPieces`),
 * clipped to `reach`.
 */
export function adjustedLabels(
  format: LaserFormat,
  adjust: SheetAdjust,
): AdjustedLabel[] {
  const dx = adjust.offsetXMm / MM_PER_IN;
  const dy = adjust.offsetYMm / MM_PER_IN;
  const bleed = adjust.bleedMm / MM_PER_IN;
  // Labels that touch (a gap under one step) share no space to bleed into,
  // the same rule the panel's note uses (`touchingLabels`).
  const halfGap = (gap: number) => (isTouchingGap(gap) ? 0 : gap / 2);
  const halfGapX = halfGap(format.gapXIn);
  const halfGapY = halfGap(format.gapYIn);
  const cols = format.cols;
  return labelRects(format).map((r, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = r.x + dx;
    const y = r.y + dy;
    const toward = (neighbor: boolean, halfGap: number, paper: number) =>
      Math.max(0, Math.min(bleed, neighbor ? halfGap : bleed, paper));
    return {
      x,
      y,
      reach: {
        left: toward(col > 0, halfGapX, x),
        right: toward(col < cols - 1, halfGapX, LETTER_IN.width - x - r.w),
        top: toward(row > 0, halfGapY, y),
        bottom: toward(
          row < format.rows - 1,
          halfGapY,
          LETTER_IN.height - y - r.h,
        ),
      },
    };
  });
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The design's rectangle in a box, centered: "cover" fills it (cropped),
 * "contain" shows it whole. `shown` is the design's displayed size (any
 * unit; only its proportion matters).
 */
export function fitRect(
  shown: { w: number; h: number },
  box: Rect,
  fit: "cover" | "contain",
): Rect {
  const scale =
    fit === "cover"
      ? Math.max(box.w / shown.w, box.h / shown.h)
      : Math.min(box.w / shown.w, box.h / shown.h);
  const w = shown.w * scale;
  const h = shown.h * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** How much of the design at the cut is stretched across the bleed. */
export const BLEED_SAMPLE_IN = 0.004;
const EPS = 1e-6;

/** One extra drawing of the design: stretched to `target`, shown in `clip`. */
export interface BleedPiece {
  clip: Rect;
  target: Rect;
}

/**
 * The bleed as a printer adds it: the design stays as it is, and past each
 * cut it reaches, the thin strip of the design right at the cut is
 * stretched over the bleed (a green design gets more green). Where the
 * design already continues past the cut (cropped, "cover"), the real design
 * shows there, and only the rest of the bleed beyond it is stretched. Where it doesn't
 * reach the cut (white space, "contain"), nothing either: the paper stays.
 *
 * Label space with its origin at one corner: `low` is the side at 0 and
 * `high` the side at w (or h), whichever way the axis points. Returns the
 * extra drawings (edges and corners), each clipped to its strip; draw the
 * design itself first, clipped to the label grown by the reach.
 */
export function bleedPieces(
  design: Rect,
  w: number,
  h: number,
  reach: { lowX: number; highX: number; lowY: number; highY: number },
): BleedPiece[] {
  type Span = { at: number; size: number };
  const axis = (
    start: number,
    size: number,
    length: number,
    low: number,
    high: number,
  ) => {
    const natural: Span = { at: start, size };
    // Low side: the strip just inside the cut, [0, s], over [-low, 0].
    // Low side: the design's own edge strip [start, start + s] is
    // stretched from the bleed's outer edge to where the design ends (at or
    // past the cut), so any real design past the cut stays as it is.
    const lowSmear =
      low > EPS && start <= EPS && -start < low - EPS
        ? (() => {
            const k = (start + BLEED_SAMPLE_IN + low) / BLEED_SAMPLE_IN;
            return { at: -low, size: size * k };
          })()
        : null;
    const end = start + size;
    // High side: [end - s, end] stretched up to the bleed's outer edge.
    const highSmear =
      high > EPS && end >= length - EPS && end - length < high - EPS
        ? (() => {
            const from = end - BLEED_SAMPLE_IN;
            const k = (length + high - from) / BLEED_SAMPLE_IN;
            return { at: from + (start - from) * k, size: size * k };
          })()
        : null;
    return [
      { lo: -low, hi: Math.min(0, start), span: lowSmear },
      { lo: 0, hi: length, span: null },
      { lo: Math.max(length, end), hi: length + high, span: highSmear },
    ].map((cell) => ({ ...cell, natural }));
  };
  const xs = axis(design.x, design.w, w, reach.lowX, reach.highX);
  const ys = axis(design.y, design.h, h, reach.lowY, reach.highY);
  const pieces: BleedPiece[] = [];
  for (const cx of xs) {
    for (const cy of ys) {
      if (!cx.span && !cy.span) continue;
      if (cx.hi - cx.lo <= EPS || cy.hi - cy.lo <= EPS) continue;
      const x = cx.span ?? cx.natural;
      const y = cy.span ?? cy.natural;
      // Nothing of the design falls in that strip: skip it.
      if (
        x.at >= cx.hi - EPS ||
        x.at + x.size <= cx.lo + EPS ||
        y.at >= cy.hi - EPS ||
        y.at + y.size <= cy.lo + EPS
      )
        continue;
      pieces.push({
        clip: { x: cx.lo, y: cy.lo, w: cx.hi - cx.lo, h: cy.hi - cy.lo },
        target: { x: x.at, y: y.at, w: x.size, h: y.size },
      });
    }
  }
  return pieces;
}

/**
 * Where the bleed can't go between labels because they touch (no gap):
 * between rows (above and below), between columns (the sides), both, or
 * neither. There it only reaches the sheet's outer labels' outside edges;
 * a print that lands high or low there is fixed by moving it.
 */
export function touchingLabels(
  format: LaserFormat,
): "rows" | "cols" | "both" | null {
  const rows = format.rows > 1 && isTouchingGap(format.gapYIn);
  const cols = format.cols > 1 && isTouchingGap(format.gapXIn);
  return rows && cols ? "both" : rows ? "rows" : cols ? "cols" : null;
}

/** The panel's note on where the bleed can't go ("" when it goes everywhere). */
export function touchingLabelsText(format: LaserFormat): string {
  switch (touchingLabels(format)) {
    case "both":
      return "En este formato las etiquetas se tocan, así que el sangrado solo sale hacia las orillas de la hoja.";
    case "rows":
      return "En este formato las filas se tocan (no hay espacio entre ellas), así que arriba y abajo el sangrado solo sale en la primera y la última fila; si sale corrida hacia arriba o abajo, muévela.";
    case "cols":
      return "En este formato las columnas se tocan (no hay espacio entre ellas), así que a los lados el sangrado solo sale en la primera y la última columna; si sale corrida a un lado, muévela.";
    default:
      return "";
  }
}

const mmText = (v: number) =>
  `${v.toLocaleString("es-MX", { maximumFractionDigits: 2 })} mm`;

/** "→ 0.5 mm · ↑ 0.25 mm · sangrado 0.75 mm", or "Sin cambios". */
export function adjustText(a: SheetAdjust): string {
  const parts: string[] = [];
  if (a.offsetXMm)
    parts.push(
      `${a.offsetXMm > 0 ? "→" : "←"} ${mmText(Math.abs(a.offsetXMm))}`,
    );
  if (a.offsetYMm)
    parts.push(
      `${a.offsetYMm > 0 ? "↓" : "↑"} ${mmText(Math.abs(a.offsetYMm))}`,
    );
  if (a.bleedMm) parts.push(`sangrado ${mmText(a.bleedMm)}`);
  return parts.length ? parts.join(" · ") : "Sin cambios";
}

export function isNoAdjust(a: SheetAdjust): boolean {
  return !a.offsetXMm && !a.offsetYMm && !a.bleedMm;
}

/** One saved version of a line's sheet. */
export interface SheetAdjustVersion extends SheetAdjust {
  version: number;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
}

/**
 * The design enlarged from the label's center so its cut line lands `grow`
 * outside the cut (each axis by its own half-size, so an oval's edge moves
 * out by `grow` on both axes).
 */
export function radialBleed(
  design: Rect,
  w: number,
  h: number,
  grow: number,
): Rect {
  const cx = w / 2;
  const cy = h / 2;
  const sx = (cx + grow) / cx;
  const sy = (cy + grow) / cy;
  return {
    x: cx + (design.x - cx) * sx,
    y: cy + (design.y - cy) * sy,
    w: design.w * sx,
    h: design.h * sy,
  };
}

/** Widest band of a curved bleed (and of the design strip it repeats). */
export const RING_BAND_IN = 0.02;
/** Bands per label at most (vector designs are drawn once per band). */
export const MAX_RING_BANDS = 8;
/**
 * The bands start this far inside the cut (under the design, drawn on top),
 * so no anti-aliased hairline of paper shows along the cut.
 */
export const RING_UNDERLAP_IN = 0.002;

/**
 * Circles and ovals: their cut is a curve inside the design's box, so the
 * box-edge stretch (`bleedPieces`) only reaches it at four points. The ring
 * past the cut is filled in thin bands instead: band [inner, outer] (inches
 * past the cut) shows the design enlarged so its cut lands on the band's
 * outer edge, so each band repeats only the strip of design just inside the
 * cut (about one band wide, at most RING_BAND_IN unless the bleed needs
 * more than MAX_RING_BANDS). Draw each clipped to its own band only (never
 * inside the cut, so a transparent design shows no copy), then the design
 * itself clipped to the cut. No bleed, no bands.
 *
 * Draw them outermost first, each clipped from RING_UNDERLAP_IN inside the
 * cut out to its `outer` edge: every band then lies on the solid one before
 * it, so no hairline of paper shows between bands (butted clips leave one).
 */
export function radialBleedBands(
  design: Rect,
  w: number,
  h: number,
  bleed: number,
): { inner: number; outer: number; target: Rect }[] {
  if (!(bleed > EPS)) return [];
  const n = Math.min(MAX_RING_BANDS, Math.ceil(bleed / RING_BAND_IN - 1e-9));
  return Array.from({ length: n }, (_, i) => {
    const inner = (bleed * i) / n;
    const outer = (bleed * (i + 1)) / n;
    return { inner, outer, target: radialBleed(design, w, h, outer) };
  });
}

/** Shapes whose cut is a curve all the way round (`radialBleedBands`). */
export const curvedCut = (shape: string) =>
  shape === "circle" || shape === "oval";
