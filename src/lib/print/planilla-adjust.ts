// Staff's per-order correction of a digital-label planilla: the space
// between labels and the bleed. Where the planilla has room to spare, a
// wider space leaves room for a wider bleed, so a cut that lands a little
// off still shows design, not a white edge. The layout is the customer's
// (layoutSheet with the line's frozen settings) with the gap changed, so the
// planilla PDF and the cut file of a version always match. Pure; shared by
// the files, the admin preview and the designers' test files.
import { z } from "zod";
import { layoutSheet, digitalSheetSpec } from "@/lib/configurator/sheet-layout";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DigitalSettings } from "@/lib/settings/schema";
import { MM_PER_IN } from "./sheet-adjust";

/** The same limit as Ajustes' space between labels. */
export const MAX_GAP_MM = 25;
export const MAX_PLANILLA_BLEED_MM = MAX_GAP_MM / 2;
export const PLANILLA_STEP_MM = 0.25;

export interface PlanillaAdjust {
  /** Space between labels (the cuts), in mm. */
  gapMm: number;
  /** Design past each cut, at most half the space (never over a neighbor). */
  bleedMm: number;
}

/**
 * Bleeds round down to hundredths, so half of a space like 4.75 mm
 * (2.375) stays within it (2.37) instead of rounding over it.
 */
const bleedDown = (v: number) => Math.floor(v * 100 + 1e-9) / 100;

export const planillaAdjustSchema = z
  .object({
    // Not rounded: a line's own space (e.g. 1.5875 mm) must stay exact, or
    // changing only the bleed would move every label.
    gapMm: z.number().finite().min(0).max(MAX_GAP_MM),
    bleedMm: z
      .number()
      .finite()
      .min(0)
      .max(MAX_PLANILLA_BLEED_MM)
      .transform(bleedDown),
  })
  .refine((a) => a.bleedMm <= a.gapMm / 2 + 1e-9, {
    message: "bleed over half the gap",
  });

/**
 * The line's planilla as it prints without a correction: its frozen space
 * and today's bleed (at most half the space).
 */
export function originalPlanilla(digital: DigitalSettings): PlanillaAdjust {
  return {
    gapMm: digital.labelGapMm,
    bleedMm: bleedDown(Math.min(digital.bleedMm, digital.labelGapMm / 2)),
  };
}

/** The line's settings with the corrected space between labels. */
export function withPlanilla(
  digital: DigitalSettings,
  adjust: PlanillaAdjust,
): DigitalSettings {
  return { ...digital, labelGapMm: adjust.gapMm };
}

/**
 * Keeps a correction possible: the space within limits (not rounded, so
 * the line's own space stays exact) and the bleed at most half of it,
 * rounded down (it follows the space down when that shrinks).
 */
export function clampPlanilla(a: PlanillaAdjust): PlanillaAdjust {
  const gapMm = Math.min(MAX_GAP_MM, Math.max(0, a.gapMm));
  const bleedMm = bleedDown(Math.min(gapMm / 2, Math.max(0, a.bleedMm)));
  return { gapMm, bleedMm };
}

const perSheetAt = (
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">,
  digital: DigitalSettings,
  gapMm: number,
) =>
  layoutSheet(
    config.widthIn,
    config.heightIn,
    digitalSheetSpec({ ...digital, labelGapMm: gapMm }, config.shape),
  ).perSheet;

/**
 * The widest space (in steps) that still fits as many labels per planilla
 * as the line's own: room the planilla has to spare. Never less than the
 * line's space.
 */
export function maxGapKeeping(
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">,
  digital: DigitalSettings,
): number {
  const base = perSheetAt(config, digital, digital.labelGapMm);
  let best = digital.labelGapMm;
  for (
    let gap =
      Math.ceil(digital.labelGapMm / PLANILLA_STEP_MM) * PLANILLA_STEP_MM;
    gap <= MAX_GAP_MM + 1e-9;
    gap += PLANILLA_STEP_MM
  ) {
    if (perSheetAt(config, digital, gap) >= base) best = gap;
  }
  return best;
}

const mmText = (v: number) =>
  `${v.toLocaleString("es-MX", { maximumFractionDigits: 2 })} mm`;

/** "Separación 4 mm · sangrado 2 mm". */
export function planillaAdjustText(a: PlanillaAdjust): string {
  return `Separación ${mmText(a.gapMm)} · sangrado ${mmText(a.bleedMm)}`;
}

/** " ajuste G4 S2" for a test file's name. */
export function planillaAdjustName(a: PlanillaAdjust): string {
  return ` ajuste G${a.gapMm} S${a.bleedMm}`;
}

export const samePlanilla = (a: PlanillaAdjust, b: PlanillaAdjust) =>
  a.gapMm === b.gapMm && a.bleedMm === b.bleedMm;

export const bleedInOf = (a: PlanillaAdjust) => a.bleedMm / MM_PER_IN;

/** One saved version of a digital line's planilla. */
export interface PlanillaVersion extends PlanillaAdjust {
  version: number;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
}
