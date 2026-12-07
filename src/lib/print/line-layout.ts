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
import { MARK, pageIn, type Orientation } from "./frame";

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
  config: Pick<LabelConfig, "widthIn" | "heightIn" | "labels">,
  digital: DigitalSettings,
): PrintLayout {
  const layout = layoutSheet(
    config.widthIn,
    config.heightIn,
    digitalSheetSpec(digital),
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
