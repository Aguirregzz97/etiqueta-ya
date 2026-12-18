// The planilla settings a digital line was priced with, frozen on the order
// line at checkout, so its print files (layout, sheet count) match what the
// customer paid even after the owner edits /admin/ajustes. Pure.
import { z } from "zod";
import type { LaserFormatId } from "@/lib/laser/formats";
import type { DigitalSettings, LaserSettings } from "@/lib/settings/schema";

/** Planillas centered and kept clear of the marks (lines from Dec 2026 on). */
const CENTERED_LAYOUT = 2;

export type PrintSpec = Pick<
  DigitalSettings,
  | "sheetMarginXIn"
  | "sheetMarginYIn"
  | "labelGapMm"
  | "minSheets"
  | "markClearanceMm"
> & { layoutVersion: typeof CENTERED_LAYOUT };

export const printSpecSchema = z.object({
  sheetMarginXIn: z.number().min(0),
  sheetMarginYIn: z.number().min(0),
  labelGapMm: z.number().min(0),
  minSheets: z.number().int().min(1),
  // Lines frozen before the marks' keep-out: none (their labels per
  // planilla stay what the customer paid for).
  markClearanceMm: z.number().min(0).default(0),
  // Absent: frozen before centering, so packed in the corner as then.
  layoutVersion: z.literal(CENTERED_LAYOUT).optional(),
});

export function printSpecOf(digital: DigitalSettings): PrintSpec {
  return {
    sheetMarginXIn: digital.sheetMarginXIn,
    sheetMarginYIn: digital.sheetMarginYIn,
    labelGapMm: digital.labelGapMm,
    minSheets: digital.minSheets,
    markClearanceMm: digital.markClearanceMm,
    layoutVersion: CENTERED_LAYOUT,
  };
}

/**
 * Today's digital settings with the line's frozen planilla on top; `frozen`
 * is false for lines ordered before it was saved (today's settings). Lines
 * frozen before centering, and older ones, keep the corner-packed layout
 * with no keep-out (`legacyLayout`), so a planilla printed back then still
 * matches the cut file downloaded now, and the count stays as paid.
 */
export function digitalForLine(
  current: DigitalSettings,
  stored: unknown,
): { digital: DigitalSettings; frozen: boolean } {
  const parsed = printSpecSchema.safeParse(stored);
  if (!parsed.success) {
    return {
      digital: { ...current, markClearanceMm: 0, legacyLayout: true },
      frozen: false,
    };
  }
  const { layoutVersion, ...spec } = parsed.data;
  return {
    digital: {
      ...current,
      ...spec,
      ...(layoutVersion === CENTERED_LAYOUT
        ? {}
        : { markClearanceMm: 0, legacyLayout: true }),
    },
    frozen: true,
  };
}

/** A laser line's frozen sheet: its format's layout and the minimum sheets. */
export interface LaserPrintSpec {
  layout: LaserSettings["formats"][LaserFormatId];
  minSheets: number;
}

const laserPrintSpecSchema = z.object({
  layout: z.object({
    marginTopIn: z.number().min(0),
    marginLeftIn: z.number().min(0),
    gapXIn: z.number().min(0),
    gapYIn: z.number().min(0),
  }),
  minSheets: z.number().int().min(1),
});

export function laserPrintSpecOf(
  formatId: LaserFormatId,
  laser: LaserSettings,
): LaserPrintSpec {
  return { layout: laser.formats[formatId], minSheets: laser.minSheets };
}

/**
 * Today's laser settings with the line's frozen layout and minimum on top;
 * `frozen` is false for lines ordered before it was saved.
 */
export function laserForLine(
  current: LaserSettings,
  formatId: LaserFormatId,
  stored: unknown,
): { laser: LaserSettings; frozen: boolean } {
  const spec = laserPrintSpecSchema.safeParse(stored);
  if (!spec.success) return { laser: current, frozen: false };
  return {
    laser: {
      ...current,
      minSheets: spec.data.minSheets,
      formats: { ...current.formats, [formatId]: spec.data.layout },
    },
    frozen: true,
  };
}
