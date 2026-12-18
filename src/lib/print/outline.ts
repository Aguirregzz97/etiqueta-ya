// Label cut lines as closed polylines in inches, for the cutter (PLT) and
// the bleed clip (PDF). Pure.
import { ROUNDED_CORNER_RADIUS_IN } from "@/lib/configurator/options";
import type { ShapeId } from "@/lib/configurator/types";

export type Point = [number, number];

/** Longest straight step along a curve: 0.3 mm. */
export const MAX_STEP_IN = 0.3 / 25.4;

function arc(
  cx: number,
  cy: number,
  r: number,
  from: number,
  to: number,
  step: number,
): Point[] {
  const n = Math.max(2, Math.ceil((Math.abs(to - from) * r) / step));
  const pts: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Ellipse perimeter (Ramanujan), to pick how many steps a curve needs. */
function ellipsePerimeter(rx: number, ry: number): number {
  const h = (rx - ry) ** 2 / (rx + ry) ** 2;
  return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

/**
 * A rectangle or rounded label (radius 0 = square corners) grown by its own
 * reach on each side, as laser sheets bleed: up to the bleed, but less (or
 * none) toward a neighbor. Same orientation as `labelOutline`, closed. Each
 * rounded corner keeps its center and grows by the reach of its two sides
 * (an elliptical arc when they differ), so the grown edge follows the
 * label's curve instead of a straight cut; equal reaches give
 * `labelOutline("rounded", w, h, reach)`.
 */
export function reachOutline(
  w: number,
  h: number,
  reach: { left: number; top: number; right: number; bottom: number },
  radius = 0,
  step = MAX_STEP_IN,
): Point[] {
  const { left, top, right, bottom } = reach;
  const r0 = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (r0 <= 0) {
    const pts: Point[] = [
      [-left, -top],
      [w + right, -top],
      [w + right, h + bottom],
      [-left, h + bottom],
    ];
    return [...pts, pts[0]];
  }
  const q = Math.PI / 2;
  const corner = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    from: number,
  ): Point[] => {
    const n = Math.max(2, Math.ceil((q * Math.max(rx, ry)) / step));
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = from + (q * i) / n;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Point;
    });
  };
  const pts = [
    ...corner(w - r0, r0, r0 + right, r0 + top, -q),
    ...corner(w - r0, h - r0, r0 + right, r0 + bottom, 0),
    ...corner(r0, h - r0, r0 + left, r0 + bottom, q),
    ...corner(r0, r0, r0 + left, r0 + top, 2 * q),
  ];
  return [...pts, pts[0]];
}

/**
 * The label's outline with its top-left at (0, 0), clockwise on screen
 * (y down), closed (the first point repeated last). `grow` offsets it
 * outward (the bleed): straight sides move out, corner and ellipse radii
 * grow by the same amount.
 */
export function labelOutline(
  shape: ShapeId,
  w: number,
  h: number,
  grow = 0,
  step = MAX_STEP_IN,
  /** Rounded labels' corner radius (laser formats pass their own). */
  radius = ROUNDED_CORNER_RADIUS_IN,
): Point[] {
  const g = grow;
  let pts: Point[];
  switch (shape) {
    case "rectangle":
      pts = [
        [-g, -g],
        [w + g, -g],
        [w + g, h + g],
        [-g, h + g],
      ];
      break;
    case "rounded": {
      const r0 = Math.max(0, Math.min(radius, w / 2, h / 2));
      const r = r0 + g;
      const q = Math.PI / 2;
      pts = [
        ...arc(w - r0, r0, r, -q, 0, step),
        ...arc(w - r0, h - r0, r, 0, q, step),
        ...arc(r0, h - r0, r, q, 2 * q, step),
        ...arc(r0, r0, r, 2 * q, 3 * q, step),
      ];
      break;
    }
    case "circle":
    case "oval": {
      const rx = w / 2 + g;
      const ry = h / 2 + g;
      const n = Math.max(16, Math.ceil(ellipsePerimeter(rx, ry) / step));
      pts = [];
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n - Math.PI;
        pts.push([w / 2 + rx * Math.cos(a), h / 2 + ry * Math.sin(a)]);
      }
      break;
    }
  }
  return [...pts, pts[0]];
}

/** Where a label sits on the page (the layout's placement). */
export interface PlacedBox {
  x: number;
  y: number;
  /** Footprint on the page (w and h swapped for a turned label). */
  w: number;
  h: number;
  rotated: boolean;
}

/**
 * Moves an outline from label space to the page: the printable area's
 * origin plus the placement; a rotated label turns 90° clockwise about its
 * top-left, then sits in its footprint (like the customer's preview).
 */
export function placeOutline(
  pts: Point[],
  p: PlacedBox,
  origin: { ox: number; oy: number },
): Point[] {
  const left = origin.ox + p.x;
  const top = origin.oy + p.y;
  return pts.map(([x, y]) =>
    p.rotated ? [left + p.w - y, top + x] : [left + x, top + y],
  );
}
