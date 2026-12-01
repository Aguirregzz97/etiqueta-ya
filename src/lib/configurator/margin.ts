import {
  MARGIN_PRESETS_IN,
  MIN_ART_IN,
  ROUNDED_CORNER_RADIUS_IN,
} from "./options";
import { shapePath } from "./shape-path";
import type { ShapeId, Unit } from "./types";
import { formatLength } from "./units";

const EPS = 1e-9;

/** Largest margin that still leaves MIN_ART_IN of artwork on the short side. */
export function maxMarginIn(widthIn: number, heightIn: number): number {
  return Math.max(0, (Math.min(widthIn, heightIn) - MIN_ART_IN) / 2);
}

export function allowedMargins(widthIn: number, heightIn: number): number[] {
  const max = maxMarginIn(widthIn, heightIn) + EPS;
  return MARGIN_PRESETS_IN.filter((m) => m <= max);
}

/** The largest allowed preset not above `marginIn` (0 is always allowed). */
export function fitMargin(
  marginIn: number,
  widthIn: number,
  heightIn: number,
): number {
  const fitting = allowedMargins(widthIn, heightIn).filter(
    (m) => m <= marginIn + EPS,
  );
  return fitting.length > 0 ? fitting[fitting.length - 1] : 0;
}

export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the artwork goes: the label's box shrunk by the margin on every side. */
export function artBox(
  widthIn: number,
  heightIn: number,
  marginIn: number,
  x = 0,
  y = 0,
): ArtBox {
  return {
    x: x + marginIn,
    y: y + marginIn,
    w: widthIn - 2 * marginIn,
    h: heightIn - 2 * marginIn,
  };
}

/** The artwork's clip: the label's shape inset evenly by the margin. */
export function artPath(
  shape: ShapeId,
  widthIn: number,
  heightIn: number,
  marginIn: number,
  x = 0,
  y = 0,
): string {
  const box = artBox(widthIn, heightIn, marginIn, x, y);
  return shapePath(
    shape,
    box.w,
    box.h,
    box.x,
    box.y,
    Math.max(0, ROUNDED_CORNER_RADIUS_IN - marginIn),
  );
}

const FRACTIONS = new Map<number, string>([
  [1 / 16, "1/16"],
  [1 / 8, "1/8"],
  [1 / 4, "1/4"],
]);

/** A margin as the customer reads it: "Sin margen", "1/8 in" or "0.32 cm". */
export function marginLabel(marginIn: number, unit: Unit): string {
  if (marginIn === 0) return "Sin margen";
  return unit === "in"
    ? `${FRACTIONS.get(marginIn) ?? marginIn} in`
    : formatLength(marginIn, "cm");
}
