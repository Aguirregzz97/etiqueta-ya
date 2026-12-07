// The Shark SD cutter's frame, reverse-engineered from the shop's AIDCut
// files: four registration marks (Ø 5 mm, centers 10 mm from each edge of
// the 11 × 17″ sheet) and HPGL coordinates at 40 units per mm. The cutter's
// frame is the landscape sheet with its origin at the top-right mark, X
// running left along the 17″ side and Y down along the 11″ side; a portrait
// sheet is that frame turned 90° clockwise. Pure.

export type Orientation = "portrait" | "landscape";

export const UNITS_PER_MM = 40;
export const MARK = { diameterMm: 5, insetMm: 10 } as const;
/** Distance between mark centers, in cutter units (the PLT header's numbers). */
export const MARK_SPAN_UNITS = { x: 16472, y: 10376 } as const;

const MM_PER_IN = 25.4;
const inset = MARK.insetMm / MM_PER_IN;

export function pageIn(o: Orientation): { width: number; height: number } {
  return o === "portrait"
    ? { width: 11, height: 17 }
    : { width: 17, height: 11 };
}

/** A point on the page (inches from its top-left) in cutter units. */
export function toCutter(
  xIn: number,
  yIn: number,
  o: Orientation,
): [number, number] {
  const xMm = xIn * MM_PER_IN - MARK.insetMm;
  const yMm = yIn * MM_PER_IN - MARK.insetMm;
  const along = o === "landscape" ? xMm : yMm; // the sheet's long side
  const across = o === "landscape" ? yMm : xMm;
  const x = MARK_SPAN_UNITS.x - along * UNITS_PER_MM;
  const y =
    o === "landscape"
      ? across * UNITS_PER_MM
      : MARK_SPAN_UNITS.y - across * UNITS_PER_MM;
  // + 0 turns -0 into 0.
  return [Math.round(x) + 0, Math.round(y) + 0];
}

/** The four mark centers, in page inches. */
export function markCentersIn(o: Orientation): [number, number][] {
  const { width, height } = pageIn(o);
  return [
    [inset, inset],
    [width - inset, inset],
    [inset, height - inset],
    [width - inset, height - inset],
  ];
}

/**
 * The magenta feed arrow, as the plugin draws it: on the line between two
 * marks, 12–27 mm from the mark at the end of the cutter's X axis, pointing
 * away from it (landscape: right of the top-left mark, pointing left;
 * portrait: below the top-right mark, pointing up).
 */
export function arrowIn(o: Orientation): {
  tail: [number, number];
  head: [number, number];
} {
  const near = (MARK.insetMm + 12) / MM_PER_IN;
  const far = (MARK.insetMm + 27) / MM_PER_IN;
  if (o === "landscape") {
    return { tail: [far, inset], head: [near, inset] };
  }
  const x = pageIn(o).width - inset;
  return { tail: [x, far], head: [x, near] };
}
