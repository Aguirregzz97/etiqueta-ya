// US Letter laser label sheets. The single source of truth for label sizes,
// used by /hojas-laser, /etiquetas-laser and the laser configurator.

export type LaserFormatId = "4" | "6" | "14" | "20" | "80" | "84";

export interface LaserFormat {
  /** Labels per sheet as a string; used in URLs (?formato=20). */
  id: LaserFormatId;
  perSheet: number;
  cols: number;
  rows: number;
  labelWidthIn: number;
  labelHeightIn: number;
  /** Sheet edge → first row. */
  marginTopIn: number;
  /** Sheet edge → first column. */
  marginLeftIn: number;
  /** Between columns. */
  gapXIn: number;
  /** Between rows. */
  gapYIn: number;
  /** 0 = square corners. */
  cornerRadiusIn: number;
  /** Owner's catalog model number, e.g. "003". */
  model: string;
  reference?: string;
}

export const LETTER_IN = { width: 8.5, height: 11 } as const;

// Label sizes and grids are the owner's models 003, 004, 007, 008, 013, 014
// (EtiquetaYa catalog, 2026-12-01). TODO(owner): confirm sheet margins and
// gaps. Where a model matches an Avery layout we use its margins; otherwise
// the grid is centered on the sheet with no gap and square corners.
export const LASER_FORMATS: readonly LaserFormat[] = [
  {
    id: "4",
    model: "003",
    perSheet: 4,
    cols: 2,
    rows: 2,
    labelWidthIn: 4.25,
    labelHeightIn: 5.5,
    marginTopIn: 0,
    marginLeftIn: 0,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
  },
  {
    id: "6",
    model: "004",
    perSheet: 6,
    cols: 2,
    rows: 3,
    labelWidthIn: 4,
    labelHeightIn: 10 / 3,
    marginTopIn: 0.5,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.125,
    reference: "Avery 5164",
  },
  {
    id: "14",
    model: "007",
    perSheet: 14,
    cols: 2,
    rows: 7,
    labelWidthIn: 4,
    labelHeightIn: 1 + 7 / 16,
    marginTopIn: (11 - 7 * (1 + 7 / 16)) / 2,
    marginLeftIn: (8.5 - 2 * 4) / 2,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
  },
  {
    id: "20",
    model: "008",
    perSheet: 20,
    cols: 2,
    rows: 10,
    labelWidthIn: 4,
    labelHeightIn: 1,
    marginTopIn: 0.5,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.0625,
    reference: "Avery 5161",
  },
  {
    id: "80",
    model: "013",
    perSheet: 80,
    cols: 4,
    rows: 20,
    labelWidthIn: 1.75,
    labelHeightIn: 0.5,
    marginTopIn: 0.5,
    marginLeftIn: 0.28125,
    gapXIn: 0.3125,
    gapYIn: 0,
    cornerRadiusIn: 0.0625,
    reference: "Avery 5167",
  },
  {
    id: "84",
    model: "014",
    perSheet: 84,
    cols: 6,
    rows: 14,
    labelWidthIn: 1.25,
    labelHeightIn: 0.75,
    marginTopIn: (11 - 14 * 0.75) / 2,
    marginLeftIn: (8.5 - 6 * 1.25) / 2,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
  },
];

export function findLaserFormat(id: string): LaserFormat | undefined {
  return LASER_FORMATS.find((f) => f.id === id);
}

export interface LabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Every label's rectangle on the sheet, row by row, in inches. */
export function labelRects(format: LaserFormat): LabelRect[] {
  const rects: LabelRect[] = [];
  for (let row = 0; row < format.rows; row++) {
    for (let col = 0; col < format.cols; col++) {
      rects.push({
        x: format.marginLeftIn + col * (format.labelWidthIn + format.gapXIn),
        y: format.marginTopIn + row * (format.labelHeightIn + format.gapYIn),
        w: format.labelWidthIn,
        h: format.labelHeightIn,
      });
    }
  }
  return rects;
}

/**
 * Inches the way the shop writes them: exact fractions in halves through
 * sixteenths or thirds (1 7/16, 3 1/3, 3/4), else up to two decimals.
 */
export function formatInches(value: number): string {
  const whole = Math.floor(value + 1e-9);
  const frac = value - whole;
  // Ascending denominators, so the first exact match is already reduced.
  for (const den of [2, 3, 4, 8, 16]) {
    const num = Math.round(frac * den);
    if (Math.abs(frac - num / den) > 1e-9) continue;
    if (num === 0) return String(whole);
    if (num === den) return String(whole + 1);
    return whole > 0 ? `${whole} ${num}/${den}` : `${num}/${den}`;
  }
  return String(Number(value.toFixed(2)));
}
