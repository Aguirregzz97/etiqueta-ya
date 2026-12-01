import { SIZE_LIMITS_IN } from "./options";
import type { ShapeId, Unit } from "./types";

export const CM_PER_IN = 2.54;

export function toUnit(valueIn: number, unit: Unit): number {
  return unit === "in" ? valueIn : valueIn * CM_PER_IN;
}

export function fromUnit(value: number, unit: Unit): number {
  return unit === "in" ? value : value / CM_PER_IN;
}

/**
 * Clamps a label to 0.5 in per side and to the printable area in its best
 * orientation: the long side ≤ maxLong, the short side ≤ maxShort.
 */
export function clampSizeIn(
  widthIn: number,
  heightIn: number,
): { widthIn: number; heightIn: number; clamped: boolean } {
  const atLeastMin = (v: number) =>
    Number.isFinite(v) ? Math.max(SIZE_LIMITS_IN.min, v) : SIZE_LIMITS_IN.min;
  const w = atLeastMin(widthIn);
  const h = atLeastMin(heightIn);
  const long = Math.min(Math.max(w, h), SIZE_LIMITS_IN.maxLong);
  const short = Math.min(Math.min(w, h), SIZE_LIMITS_IN.maxShort);
  const next =
    w >= h
      ? { widthIn: long, heightIn: short }
      : { widthIn: short, heightIn: long };
  return {
    ...next,
    clamped: next.widthIn !== widthIn || next.heightIn !== heightIn,
  };
}

/**
 * Scales a size by one factor so both sides fit the limits, keeping its
 * aspect ratio. Too big: scale down. Too thin: scale up until the short side
 * reaches the minimum, if the long side still fits. Otherwise the caller's
 * per-side clamp applies.
 */
export function fitAspectIn(
  widthIn: number,
  heightIn: number,
): { widthIn: number; heightIn: number } {
  if (
    !Number.isFinite(widthIn) ||
    !Number.isFinite(heightIn) ||
    widthIn <= 0 ||
    heightIn <= 0
  ) {
    return { widthIn, heightIn };
  }
  const { min, maxLong, maxShort } = SIZE_LIMITS_IN;
  const long = Math.max(widthIn, heightIn);
  const short = Math.min(widthIn, heightIn);
  let scale = Math.min(1, maxLong / long, maxShort / short);
  if (short * scale < min) {
    const up = min / short;
    if (long * up <= maxLong) scale = up;
  }
  return { widthIn: widthIn * scale, heightIn: heightIn * scale };
}

/** Decimals shown in the editable size inputs (enough for workbook-exact sizes). */
export const SIZE_INPUT_DECIMALS = 5;

/** Editable text for a size input: up to SIZE_INPUT_DECIMALS decimals, trailing zeros dropped. */
export function formatSizeInput(valueIn: number, unit: Unit): string {
  return String(Number(toUnit(valueIn, unit).toFixed(SIZE_INPUT_DECIMALS)));
}

export function formatLength(valueIn: number, unit: Unit): string {
  return `${Number(toUnit(valueIn, unit).toFixed(2))} ${unit}`;
}

export function applyShapeRule(
  widthIn: number,
  heightIn: number,
  shape: ShapeId,
  changed: "width" | "height",
): { widthIn: number; heightIn: number } {
  if (shape !== "circle") return { widthIn, heightIn };
  return changed === "height"
    ? { widthIn: heightIn, heightIn }
    : { widthIn, heightIn: widthIn };
}
