// US Letter laser label sheets. The single source of truth for label sizes,
// used by /hojas-laser, /etiquetas-en-hoja and the laser configurator.

import type { LaserSettings } from "@/lib/settings/schema";

export type LaserFormatId = "1" | "2" | "30" | "50" | "80" | "84";

export interface LaserFormat {
  /** Labels per sheet as a string; used in URLs (?formato=30). */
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
  /** Owner's catalog model number, e.g. "0530". */
  model: string;
  /** Short customer-facing name, e.g. "Mediana". */
  name: string;
  reference?: string;
}

export const LETTER_IN = { width: 8.5, height: 11 } as const;

export const LASER_FORMAT_IDS = [
  "1",
  "2",
  "30",
  "50",
  "80",
  "84",
] as const satisfies readonly LaserFormatId[];

// The owner's best-selling adhesive laser formats (2026 price lists, Grupo
// Empresarial CT). Margins and gaps are the owner's measurements (Dec 2026);
// these defaults are centered on the sheet (formats.test.ts checks). Values
// saved in /admin/ajustes override them and aren't checked for centering.
export const LASER_FORMATS: readonly LaserFormat[] = [
  {
    id: "1",
    name: "Hoja completa",
    model: "2537",
    perSheet: 1,
    cols: 1,
    rows: 1,
    labelWidthIn: 8.5,
    labelHeightIn: 11,
    marginTopIn: 0,
    marginLeftIn: 0,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
  },
  {
    id: "2",
    name: "Media hoja",
    model: "2539",
    perSheet: 2,
    cols: 1,
    rows: 2,
    labelWidthIn: 8.5,
    labelHeightIn: 5.5,
    marginTopIn: 0,
    marginLeftIn: 0,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
  },
  {
    id: "30",
    name: "Mediana",
    model: "0530",
    perSheet: 30,
    cols: 3,
    rows: 10,
    labelWidthIn: 2.625,
    labelHeightIn: 1,
    marginTopIn: 0.5,
    marginLeftIn: 0.1875,
    gapXIn: 0.125,
    gapYIn: 0,
    cornerRadiusIn: 0.0625,
    reference: "Avery 5160",
  },
  {
    id: "50",
    name: "Chica",
    model: "5030",
    perSheet: 50,
    cols: 5,
    rows: 10,
    labelWidthIn: 1.5,
    labelHeightIn: 1,
    marginTopIn: 0.5,
    marginLeftIn: 0.5,
    gapXIn: 0,
    gapYIn: 0,
    cornerRadiusIn: 0,
  },
  {
    id: "80",
    name: "Mini",
    model: "2538",
    perSheet: 80,
    cols: 4,
    rows: 20,
    labelWidthIn: 1.75,
    labelHeightIn: 0.5,
    marginTopIn: 0.5,
    marginLeftIn: 0.375,
    gapXIn: 0.25,
    gapYIn: 0,
    cornerRadiusIn: 0.0625,
  },
  {
    id: "84",
    name: "Micro",
    model: "2540",
    perSheet: 84,
    cols: 6,
    rows: 14,
    labelWidthIn: 1.25,
    labelHeightIn: 0.75,
    marginTopIn: 0.25,
    marginLeftIn: 0.1875,
    gapXIn: 0.125,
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

const FRACTION_GLYPHS: Record<string, string> = {
  "1/2": "½",
  "1/3": "⅓",
  "2/3": "⅔",
  "1/4": "¼",
  "3/4": "¾",
  "1/8": "⅛",
  "3/8": "⅜",
  "5/8": "⅝",
  "7/8": "⅞",
};

/** Inches for display: single-glyph fractions where one exists (8½, 2⅝, ½). */
export function prettyInches(value: number): string {
  const plain = formatInches(value);
  const match = /^(?:(\d+) )?(\d+\/\d+)$/.exec(plain);
  const glyph = match ? FRACTION_GLYPHS[match[2]] : undefined;
  if (!match || !glyph) return plain;
  return `${match[1] ?? ""}${glyph}`;
}

/** A label size for display, e.g. "8½ × 11″". */
export function formatSize(widthIn: number, heightIn: number): string {
  return `${prettyInches(widthIn)} × ${prettyInches(heightIn)}″`;
}

/** The formats with the sheet layout saved in the admin settings. */
export function laserFormats(
  laser: Pick<LaserSettings, "formats">,
): readonly LaserFormat[] {
  return LASER_FORMATS.map((f) => ({ ...f, ...laser.formats[f.id] }));
}

/** Overflow smaller than this (float noise) still counts as fitting. */
export const SHEET_FIT_EPS_IN = 1e-9;

/**
 * The bottom and right margins a layout leaves on the letter sheet (what is
 * left after the top/left margin, the labels and the gaps). Below
 * `-SHEET_FIT_EPS_IN` the labels run off the sheet.
 */
export function leftoverMarginsIn(format: LaserFormat): {
  bottom: number;
  right: number;
} {
  return {
    bottom:
      LETTER_IN.height -
      format.marginTopIn -
      format.rows * format.labelHeightIn -
      (format.rows - 1) * format.gapYIn,
    right:
      LETTER_IN.width -
      format.marginLeftIn -
      format.cols * format.labelWidthIn -
      (format.cols - 1) * format.gapXIn,
  };
}

export function runsOffSheet(leftoverIn: number): boolean {
  return leftoverIn < -SHEET_FIT_EPS_IN;
}
