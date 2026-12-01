// US Letter laser label sheets. The single source of truth for label sizes,
// used by /hojas-laser, /etiquetas-laser and the laser configurator.

export type LaserFormatId = "1" | "2" | "6" | "10" | "14" | "30";

export interface LaserFormat {
  /** Labels per sheet as a string; used in URLs (?formato=10). */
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
  reference?: string;
}

export const LETTER_IN = { width: 8.5, height: 11 } as const;

// TODO(owner): confirm against our sheets. These are the standard Avery
// layouts, used provisionally until the owner sends the real measurements.
export const LASER_FORMATS: readonly LaserFormat[] = [
  {
    id: "1",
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
    reference: "Avery 5165",
  },
  {
    id: "2",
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
    reference: "Avery 5126",
  },
  {
    id: "6",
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
    id: "10",
    perSheet: 10,
    cols: 2,
    rows: 5,
    labelWidthIn: 4,
    labelHeightIn: 2,
    marginTopIn: 0.5,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.125,
    reference: "Avery 5163",
  },
  {
    id: "14",
    perSheet: 14,
    cols: 2,
    rows: 7,
    labelWidthIn: 4,
    labelHeightIn: 4 / 3,
    marginTopIn: (11 - 7 * (4 / 3)) / 2,
    marginLeftIn: 0.15625,
    gapXIn: 0.1875,
    gapYIn: 0,
    cornerRadiusIn: 0.125,
    reference: "Avery 5162",
  },
  {
    id: "30",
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

/** Up to two decimals, trailing zeros dropped: 10/3 → "3.33", 4 → "4". */
export function formatInches(value: number): string {
  return String(Number(value.toFixed(2)));
}
