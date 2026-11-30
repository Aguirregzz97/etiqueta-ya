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
