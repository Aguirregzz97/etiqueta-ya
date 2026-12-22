// Port of the VBA macro EvaluarOpcionAcomodo2 in the owner's workbook
// "Cotizador Planillas CT - Version 1.8" (sheet "Cotizador Planillas").
// Comparisons and accumulation order mirror the macro so the counts match
// it; on top, the arrangement is centered, kept clear of the cutter's
// registration marks, and ties go to the one farthest from them.
import { MARK } from "@/lib/print/frame";
import type { ShapeId } from "./types";

export const SHEET_IN = { width: 11, height: 17 } as const;
/** Printable area of the tabloid (macro: anchoDisp / largoDisp). */
export const PRINTABLE_IN = { width: 9.89763, height: 15.8937 } as const;
/** Gap between labels: the workbook's "Separacion" of 2 mm. */
export const LABEL_GAP_IN = 2 / 25.4;

/** The printable area and gap a layout uses (from the digital settings). */
export interface SheetSpec {
  printable: { width: number; height: number };
  gapIn: number;
  /**
   * The cutter reads its registration marks optically, and a dark label
   * right next to one can be taken for it. A label whose cut comes closer
   * than this to a mark's edge, plus half the gap (the most the bleed can
   * reach), is left out of the planilla. 0 or absent: off.
   */
  markClearanceIn?: number;
  /** The label's shape, for how close its cut comes to a mark (default: its box). */
  shape?: ShapeId;
  /**
   * Lines paid before the layout was centered: packed in the corner with
   * the macro's own tie, exactly as their files were first made (a print
   * from then must still match its cut file). No keep-out either.
   */
  legacyLayout?: boolean;
}

export const DEFAULT_SHEET_SPEC: SheetSpec = {
  printable: PRINTABLE_IN,
  gapIn: LABEL_GAP_IN,
};

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Rounded to 1e-6 in so the defaults reproduce the workbook's numbers exactly. */
export function digitalSheetSpec(
  d: {
    sheetMarginXIn: number;
    sheetMarginYIn: number;
    labelGapMm: number;
    /** Absent (lines frozen before it existed): no keep-out. */
    markClearanceMm?: number;
    /** Set by `digitalForLine` for lines paid before centering. */
    legacyLayout?: boolean;
  },
  shape?: ShapeId,
): SheetSpec {
  return {
    printable: {
      width: round6(SHEET_IN.width - 2 * d.sheetMarginXIn),
      height: round6(SHEET_IN.height - 2 * d.sheetMarginYIn),
    },
    gapIn: d.labelGapMm / 25.4,
    markClearanceIn: d.legacyLayout ? 0 : (d.markClearanceMm ?? 0) / 25.4,
    shape,
    ...(d.legacyLayout ? { legacyLayout: true } : {}),
  };
}

/**
 * The four registration marks' centers in a layout's area coordinates (its
 * printable area's top-left at 0, 0): the area is centered on the 11 × 17″
 * page, turned with it, and the marks sit MARK.insetMm in from each corner.
 */
function markCentersInArea(
  area: { width: number; height: number },
  landscape: boolean,
): [number, number][] {
  const pageW = landscape ? SHEET_IN.height : SHEET_IN.width;
  const pageH = landscape ? SHEET_IN.width : SHEET_IN.height;
  const ox = (pageW - area.width) / 2;
  const oy = (pageH - area.height) / 2;
  const inset = MARK.insetMm / 25.4;
  return [
    [inset - ox, inset - oy],
    [pageW - inset - ox, inset - oy],
    [inset - ox, pageH - inset - oy],
    [pageW - inset - ox, pageH - inset - oy],
  ];
}

/**
 * Past this, a label's box is far enough from a mark that its exact shape
 * doesn't matter (above any keep-out the settings allow, and the tie-break's
 * comfort distance): its box distance is used, a lower bound.
 */
const EXACT_WITHIN_IN = 50 / 25.4;

/**
 * How far a point is from a label's cut (0 inside it). Rectangles and
 * rounded labels by their box (a rounded corner is a hair farther, so this
 * errs toward keeping clear); circles and ovals by their ellipse when near.
 */
function distanceToLabel(
  [mx, my]: [number, number],
  p: Placement,
  shape: ShapeId | undefined,
): number {
  const dx = Math.max(p.x - mx, 0, mx - (p.x + p.w));
  const dy = Math.max(p.y - my, 0, my - (p.y + p.h));
  const box = Math.hypot(dx, dy);
  if ((shape === "circle" || shape === "oval") && box < EXACT_WITHIN_IN) {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const rx = p.w / 2;
    const ry = p.h / 2;
    if (((mx - cx) / rx) ** 2 + ((my - cy) / ry) ** 2 <= 1) return 0;
    const at = (a: number) =>
      Math.hypot(cx + rx * Math.cos(a) - mx, cy + ry * Math.sin(a) - my);
    // Coarse (every 10°), then fine (every 0.5°) around the closest.
    let bestA = 0;
    let best = Infinity;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 2 * Math.PI;
      const d = at(a);
      if (d < best) [best, bestA] = [d, a];
    }
    const step = Math.PI / 360;
    for (let i = -20; i <= 20; i++) best = Math.min(best, at(bestA + i * step));
    return best;
  }
  return box;
}

/** 1 normal, 2 label turned, 3 sheet turned, 4 both turned. */
export type LayoutOption = 1 | 2 | 3 | 4;

export interface Placement {
  /** Top-left corner in inches, inside the oriented printable area. */
  x: number;
  y: number;
  /** Footprint on the sheet, in inches. */
  w: number;
  h: number;
  /** True when the label is turned 90° relative to its configured size. */
  rotated: boolean;
}

export interface SheetLayout {
  perSheet: number;
  option: LayoutOption;
  orientation: "portrait" | "landscape";
  area: { width: number; height: number };
  cols: number;
  rows: number;
  cols2: number;
  rows2: number;
  usage: number;
  placements: Placement[];
  /**
   * Labels the macro's grid holds that were left out because they came too
   * close to a registration mark (`SheetSpec.markClearanceIn`); 0 usually.
   */
  leftOutForMarks: number;
  /** Space between the nearest label's cut and the nearest mark's edge, in. */
  markGapIn: number;
}

/** How many `size` fit in `avail` when the first starts at `start`. */
function fitCount(
  size: number,
  start: number,
  avail: number,
  gap: number,
): { count: number; end: number } {
  let end = start + size;
  if (end > avail) return { count: 0, end: start };
  let count = 1;
  while (end + (size + gap) <= avail) {
    end += size + gap;
    count++;
  }
  return { count, end };
}

function evaluate(
  option: LayoutOption,
  widthIn: number,
  heightIn: number,
  spec: SheetSpec,
): SheetLayout {
  const gap = spec.gapIn;
  const turnLabel = option === 2 || option === 4;
  const turnSheet = option === 3 || option === 4;
  const W = turnSheet ? spec.printable.height : spec.printable.width;
  const H = turnSheet ? spec.printable.width : spec.printable.height;
  const layout: SheetLayout = {
    perSheet: 0,
    option,
    orientation: turnSheet ? "landscape" : "portrait",
    area: { width: W, height: H },
    cols: 0,
    rows: 0,
    cols2: 0,
    rows2: 0,
    usage: 0,
    placements: [],
    leftOutForMarks: 0,
    markGapIn: Infinity,
  };

  // Rejections exactly as in the macro, on the unturned sizes.
  const { width: W0, height: H0 } = spec.printable;
  if (
    widthIn + heightIn > W0 + H0 ||
    widthIn > H0 ||
    heightIn > H0 ||
    (widthIn > W0 && heightIn > W0)
  ) {
    return layout;
  }

  const a = turnLabel ? heightIn : widthIn;
  const l = turnLabel ? widthIn : heightIn;

  // Main grid, left to right and top to bottom.
  const across = fitCount(a, 0, W, gap);
  const down = fitCount(l, 0, H, gap);
  // Extra block: labels turned 90° in the strip right of the grid.
  const across2 = fitCount(l, across.end + gap, W, gap);
  const down2 = fitCount(a, 0, H, gap);

  layout.cols = across.count;
  layout.rows = down.count;
  layout.cols2 = across2.count;
  layout.rows2 = down2.count;
  layout.perSheet = layout.cols * layout.rows + layout.cols2 * layout.rows2;

  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      layout.placements.push({
        x: c * (a + gap),
        y: r * (l + gap),
        w: a,
        h: l,
        rotated: turnLabel,
      });
    }
  }
  const start2 = across.end + gap;
  for (let r = 0; r < layout.rows2; r++) {
    for (let c = 0; c < layout.cols2; c++) {
      layout.placements.push({
        x: start2 + c * (l + gap),
        y: r * (a + gap),
        w: l,
        h: a,
        rotated: !turnLabel,
      });
    }
  }
  // Lines paid before centering keep the macro's corner-packed layout.
  const placed = spec.legacyLayout ? layout : centered(layout);
  const clear = clearOfMarks(placed, spec);
  return {
    ...clear,
    usage: (clear.perSheet * widthIn * heightIn) / (W0 * H0),
  };
}

/**
 * How far from a registration mark's center no label's cut may come
 * (inches; 0 = no keep-out): the mark's radius, the clearance, and the
 * bleed at its widest (half the gap), so ink never comes closer.
 */
export function markKeepOutIn(
  spec: Pick<SheetSpec, "markClearanceIn" | "gapIn">,
): number {
  const clearance = spec.markClearanceIn ?? 0;
  return clearance > 0
    ? MARK.diameterMm / 2 / 25.4 + clearance + spec.gapIn / 2
    : 0;
}

/**
 * Leaves out the labels that come too close to a registration mark (an
 * opt-in `SheetSpec.markClearanceIn`), and measures how close the kept ones
 * come (`markGapIn`, which breaks ties between the macro's options).
 */
function clearOfMarks(layout: SheetLayout, spec: SheetSpec): SheetLayout {
  if (layout.placements.length === 0) return layout;
  const marks = markCentersInArea(
    layout.area,
    layout.orientation === "landscape",
  );
  const markRadius = MARK.diameterMm / 2 / 25.4;
  const keepOut = markKeepOutIn(spec);
  // Measured once per label.
  const near = layout.placements.map((p) => ({
    p,
    d: Math.min(...marks.map((m) => distanceToLabel(m, p, spec.shape))),
  }));
  const clear = near.filter(({ d }) => d >= keepOut);
  // Never an empty planilla: a label that fills it always reaches a corner,
  // and leaving it out would make the size unsellable. It keeps its labels
  // (staff are warned when the bleed comes near a mark, `bleedNearMarks`).
  const kept = clear.length > 0 ? clear : near;
  return {
    ...layout,
    placements: kept.map(({ p }) => p),
    perSheet: kept.length,
    leftOutForMarks: layout.placements.length - kept.length,
    markGapIn: Math.min(...kept.map(({ d }) => d)) - markRadius,
  };
}

/**
 * The arrangement moved to the middle of the printable area. The macro packs
 * from the top-left corner and leaves the spare space right and below, which
 * puts the first labels right next to the cutter's registration mark (a dark
 * design there can be read as the mark). Centered, the spare space is split
 * between both sides, so every label is as far from the marks as the layout
 * allows. Counts and spacing stay the macro's; only the position changes.
 */
function centered(layout: SheetLayout): SheetLayout {
  const ps = layout.placements;
  if (ps.length === 0) return layout;
  // Both sides of the arrangement: the turned block alone (a label that
  // only fits turned) starts one gap in from the left.
  const left = Math.min(...ps.map((p) => p.x));
  const top = Math.min(...ps.map((p) => p.y));
  const right = Math.max(...ps.map((p) => p.x + p.w));
  const bottom = Math.max(...ps.map((p) => p.y + p.h));
  const dx = (layout.area.width - right - left) / 2;
  const dy = (layout.area.height - bottom - top) / 2;
  if (dx === 0 && dy === 0) return layout;
  return {
    ...layout,
    placements: layout.placements.map((p) => ({
      ...p,
      x: p.x + dx,
      y: p.y + dy,
    })),
  };
}

/**
 * Ties only move away from the macro's choice when its labels come this
 * close to a mark: past it there's room enough, and the layout stays put.
 */
const MARK_COMFORT_IN = 10 / 25.4;
/** ...and only for a real gain. */
const MARK_GAIN_IN = 1 / 25.4;

/**
 * Best of the macro's four options: the most labels; among options with as
 * many, when the chosen one comes within MARK_COMFORT_IN of a mark, the one
 * whose labels stay farthest from the marks; else the lowest option number
 * (the macro's own tie).
 */
export function layoutSheet(
  widthIn: number,
  heightIn: number,
  spec: SheetSpec = DEFAULT_SHEET_SPEC,
): SheetLayout {
  let best = evaluate(1, widthIn, heightIn, spec);
  for (const option of [2, 3, 4] as const) {
    const candidate = evaluate(option, widthIn, heightIn, spec);
    if (
      candidate.perSheet > best.perSheet ||
      (candidate.perSheet === best.perSheet &&
        candidate.perSheet > 0 &&
        !spec.legacyLayout &&
        best.markGapIn < MARK_COMFORT_IN &&
        candidate.markGapIn >= best.markGapIn + MARK_GAIN_IN)
    )
      best = candidate;
  }
  return best;
}
