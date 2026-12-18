// Where a digital-label line's labels sit on the printed planilla: the same
// layout the customer's preview shows (layoutSheet with the digital
// settings), centered on an 11 × 17″ page in the layout's orientation. Pure.
import type { LabelConfig } from "@/lib/configurator/types";
import {
  digitalSheetSpec,
  layoutSheet,
  type Placement,
} from "@/lib/configurator/sheet-layout";
import type { DigitalSettings } from "@/lib/settings/schema";
import { MARK, markCentersIn, pageIn, type Orientation } from "./frame";
import { labelOutline, placeOutline } from "./outline";

export interface PrintLayout {
  orientation: Orientation;
  page: { width: number; height: number };
  /** The printable area's top-left on the page, inches. */
  origin: { ox: number; oy: number };
  area: { width: number; height: number };
  placements: Placement[];
  perSheet: number;
  /** Planillas to print for the line's label count. */
  sheets: number;
}

export function printLayout(
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn" | "labels">,
  digital: DigitalSettings,
): PrintLayout {
  const layout = layoutSheet(
    config.widthIn,
    config.heightIn,
    digitalSheetSpec(digital, config.shape),
  );
  const page = pageIn(layout.orientation);
  const sheets =
    layout.perSheet === 0
      ? 0
      : Math.max(digital.minSheets, Math.ceil(config.labels / layout.perSheet));
  return {
    orientation: layout.orientation,
    page,
    origin: {
      ox: (page.width - layout.area.width) / 2,
      oy: (page.height - layout.area.height) / 2,
    },
    area: layout.area,
    placements: layout.placements,
    perSheet: layout.perSheet,
    sheets,
  };
}

/** The marks reach this far in from each edge (inset + radius). */
const MARK_REACH_IN = (MARK.insetMm + MARK.diameterMm / 2) / 25.4;

/**
 * True when the printable area, grown by the artwork's bleed, stays clear
 * of the registration marks.
 */
export function marksClear(l: PrintLayout, bleedIn = 0): boolean {
  return (
    l.origin.ox - bleedIn >= MARK_REACH_IN &&
    l.origin.oy - bleedIn >= MARK_REACH_IN
  );
}

/** Room the cutter's camera needs around a mark, past its edge. */
const MARK_CLEARANCE_IN = 1 / 25.4;

/**
 * True when some label's outline, grown by its bleed, comes within a
 * millimeter of a registration mark (the cutter might not read it). Exact
 * per label and shape, unlike `marksClear`, which keeps the whole printable
 * edge away from the corners.
 */
export function bleedNearMarks(
  l: PrintLayout,
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">,
  bleedIn: number,
): boolean {
  const reach = MARK.diameterMm / 2 / 25.4 + MARK_CLEARANCE_IN;
  const grown = labelOutline(
    config.shape,
    config.widthIn,
    config.heightIn,
    bleedIn,
  );
  return markCentersIn(l.orientation).some(([mx, my]) =>
    l.placements.some((p) => {
      // Only labels whose box (grown) comes near the mark can touch it.
      const x0 = l.origin.ox + p.x - bleedIn;
      const y0 = l.origin.oy + p.y - bleedIn;
      const x1 = l.origin.ox + p.x + p.w + bleedIn;
      const y1 = l.origin.oy + p.y + p.h + bleedIn;
      const dx = Math.max(x0 - mx, 0, mx - x1);
      const dy = Math.max(y0 - my, 0, my - y1);
      if (Math.hypot(dx, dy) >= reach) return false;
      const pts = placeOutline(grown, p, l.origin);
      return (
        pts.some(([x, y]) => Math.hypot(x - mx, y - my) < reach) ||
        inside(pts, mx, my)
      );
    }),
  );
}

/** Ray casting: is (x, y) inside the closed outline? */
function inside(pts: [number, number][], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      hit = !hit;
  }
  return hit;
}
