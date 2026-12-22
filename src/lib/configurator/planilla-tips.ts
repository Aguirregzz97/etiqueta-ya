// Two tips about how a size sits on the planilla, for the configurator:
// a slightly smaller size of the same shape that fits more labels per
// planilla and costs less, and how many labels the registration-mark
// keep-out costs. Pure.
import type { DigitalSettings } from "@/lib/settings/schema";
import { SIZE_LIMITS_IN } from "./options";
import { quoteOrder, type Quote } from "./pricing";
import { digitalSheetSpec, layoutSheet } from "./sheet-layout";
import type { LabelConfig } from "./types";

/**
 * Look at most this much smaller (each side, same proportion): a change
 * hard to notice on the label. With MIN_SAVING it fires on about one
 * common size in five (more often it would read as noise).
 */
export const MAX_SHRINK = 0.03;
/** Only worth suggesting from this saving on the total. */
export const MIN_SAVING = 0.1;
/** Sizes are tried 0.1% apart, rounded down to a hundredth of an inch. */
const STEP = 0.001;

export interface CheaperSize {
  widthIn: number;
  heightIn: number;
  /** How much smaller the more-cut side is than the reference, 0..MAX_SHRINK. */
  shrink: number;
  perSheet: number;
  /** The total (IVA included) at that size, same label count. */
  total: number;
  /** MXN saved on the total. */
  saving: number;
}

const floor2 = (n: number) => Math.floor(n * 100 + 1e-9) / 100;

type Size = { widthIn: number; heightIn: number };

/**
 * The size MAX_SHRINK is measured from: the design's own size while the
 * label is at it or already a little under it (a tip taken, so pressing
 * "Usar" again can't keep shrinking), else the current size.
 */
function referenceSize(current: Size, design: Size | null): Size {
  if (!design) return current;
  const within = (c: number, d: number) =>
    c <= d + 1e-9 && c >= d * (1 - MAX_SHRINK) - 1e-9;
  return within(current.widthIn, design.widthIn) &&
    within(current.heightIn, design.heightIn)
    ? design
    : current;
}

/**
 * The closest smaller size of the same shape (both sides scaled alike, so
 * the design still fits the same way) that fits more labels per planilla
 * and lowers the total by at least MIN_SAVING; null when there's none with
 * each side within MAX_SHRINK of the reference (`referenceSize`: the
 * design's size, `designSize`, when the label is still near it).
 */
export function cheaperSize(
  config: Pick<
    LabelConfig,
    "material" | "laminate" | "shape" | "widthIn" | "heightIn" | "labels"
  >,
  current: Quote,
  mxnPerUsd: number,
  digital: DigitalSettings,
  designSize: Size | null = null,
): CheaperSize | null {
  if (!current.fits) return null;
  const ref = referenceSize(config, designSize);
  const cut = (side: number, refSide: number) => 1 - side / refSide;
  let last = "";
  for (let s = 1 - STEP; s >= 1 - MAX_SHRINK - 1e-9; s -= STEP) {
    const widthIn = floor2(config.widthIn * s);
    const heightIn =
      config.shape === "circle" ? widthIn : floor2(config.heightIn * s);
    if (widthIn < SIZE_LIMITS_IN.min || heightIn < SIZE_LIMITS_IN.min) break;
    // Rounding down can cut a short side a little more: never past the limit.
    const shrink = Math.max(
      cut(widthIn, ref.widthIn),
      cut(heightIn, ref.heightIn),
    );
    if (shrink > MAX_SHRINK + 1e-9) break;
    const key = `${widthIn}x${heightIn}`;
    if (key === last) continue;
    last = key;
    const q = quoteOrder({ ...config, widthIn, heightIn }, mxnPerUsd, digital);
    if (
      q.fits &&
      q.perSheet > current.perSheet &&
      q.total <= current.total * (1 - MIN_SAVING)
    ) {
      return {
        widthIn,
        heightIn,
        shrink,
        perSheet: q.perSheet,
        total: q.total,
        saving: current.total - q.total,
      };
    }
  }
  return null;
}

/**
 * How many labels per planilla the registration-mark keep-out costs at
 * this size: the count without it minus the count with it (0 usually).
 */
export function labelsLostToMarks(
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">,
  current: Quote,
  digital: DigitalSettings,
): number {
  if (!current.fits || !(digital.markClearanceMm > 0)) return 0;
  const free = layoutSheet(
    config.widthIn,
    config.heightIn,
    digitalSheetSpec({ ...digital, markClearanceMm: 0 }, config.shape),
  ).perSheet;
  return Math.max(0, free - current.perSheet);
}
