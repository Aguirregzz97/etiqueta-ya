import { ROUNDED_CORNER_RADIUS_IN } from "./options";
import type { ShapeId } from "./types";

export function shapePath(
  shape: ShapeId,
  w: number,
  h: number,
  x = 0,
  y = 0,
  radius: number = ROUNDED_CORNER_RADIUS_IN,
): string {
  switch (shape) {
    case "rectangle":
      return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    case "rounded": {
      const r = Math.min(radius, w / 2, h / 2);
      return (
        `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}` +
        `V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
        `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}` +
        `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
      );
    }
    case "circle":
    case "oval": {
      const rx = w / 2;
      const ry = h / 2;
      const cx = x + rx;
      const cy = y + ry;
      return (
        `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}` +
        `A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
      );
    }
  }
}
