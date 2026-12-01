import { ROUNDED_CORNER_RADIUS_IN } from "./options";
import type { ShapeId } from "./types";

/** Cut length of one label in inches (the laser follows the real outline). */
export function perimeterIn(shape: ShapeId, w: number, h: number): number {
  switch (shape) {
    case "rectangle":
      return 2 * (w + h);
    case "rounded": {
      const r = Math.min(ROUNDED_CORNER_RADIUS_IN, w / 2, h / 2);
      return 2 * (w + h) - 8 * r + 2 * Math.PI * r;
    }
    case "circle":
      return Math.PI * w;
    case "oval": {
      const a = w / 2;
      const b = h / 2;
      return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    }
  }
}
