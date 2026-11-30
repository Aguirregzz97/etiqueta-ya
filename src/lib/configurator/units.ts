import { SIZE_LIMITS_IN } from "./options";
import type { ShapeId, Unit } from "./types";

export const CM_PER_IN = 2.54;

export function toUnit(valueIn: number, unit: Unit): number {
  return unit === "in" ? valueIn : valueIn * CM_PER_IN;
}

export function fromUnit(value: number, unit: Unit): number {
  return unit === "in" ? value : value / CM_PER_IN;
}

export function clampSizeIn(valueIn: number): {
  value: number;
  clamped: boolean;
} {
  if (!Number.isFinite(valueIn))
    return { value: SIZE_LIMITS_IN.min, clamped: true };
  const value = Math.min(
    SIZE_LIMITS_IN.max,
    Math.max(SIZE_LIMITS_IN.min, valueIn),
  );
  return { value, clamped: value !== valueIn };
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
