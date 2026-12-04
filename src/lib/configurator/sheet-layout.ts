// Port of the VBA macro EvaluarOpcionAcomodo2 in the owner's workbook
// "Cotizador Planillas CT - Version 1.8" (sheet "Cotizador Planillas").
// Comparisons and accumulation order mirror the macro so results match it.

export const SHEET_IN = { width: 11, height: 17 } as const;
/** Printable area of the tabloid (macro: anchoDisp / largoDisp). */
export const PRINTABLE_IN = { width: 9.89763, height: 15.8937 } as const;
/** Gap between labels: the workbook's "Separacion" of 2 mm. */
export const LABEL_GAP_IN = 2 / 25.4;

/** The printable area and gap a layout uses (from the digital settings). */
export interface SheetSpec {
  printable: { width: number; height: number };
  gapIn: number;
}

export const DEFAULT_SHEET_SPEC: SheetSpec = {
  printable: PRINTABLE_IN,
  gapIn: LABEL_GAP_IN,
};

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Rounded to 1e-6 in so the defaults reproduce the workbook's numbers exactly. */
export function digitalSheetSpec(d: {
  sheetMarginXIn: number;
  sheetMarginYIn: number;
  labelGapMm: number;
}): SheetSpec {
  return {
    printable: {
      width: round6(SHEET_IN.width - 2 * d.sheetMarginXIn),
      height: round6(SHEET_IN.height - 2 * d.sheetMarginYIn),
    },
    gapIn: d.labelGapMm / 25.4,
  };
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
  layout.usage = (layout.perSheet * widthIn * heightIn) / (W0 * H0);
  return layout;
}

/** Best of the macro's four options; ties keep the lowest option number. */
export function layoutSheet(
  widthIn: number,
  heightIn: number,
  spec: SheetSpec = DEFAULT_SHEET_SPEC,
): SheetLayout {
  let best = evaluate(1, widthIn, heightIn, spec);
  for (const option of [2, 3, 4] as const) {
    const candidate = evaluate(option, widthIn, heightIn, spec);
    if (candidate.perSheet > best.perSheet) best = candidate;
  }
  return best;
}
