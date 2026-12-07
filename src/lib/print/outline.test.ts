import { describe, expect, it } from "vitest";
import { labelOutline, placeOutline } from "./outline";

const extents = (pts: [number, number][]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

describe("labelOutline", () => {
  it("is a closed polyline with the label's extents", () => {
    for (const shape of ["rectangle", "rounded", "circle", "oval"] as const) {
      const pts = labelOutline(shape, 3, 2);
      expect(pts[0]).toEqual(pts.at(-1));
      const [x0, y0, x1, y1] = extents(pts);
      expect(x0).toBeCloseTo(0, 6);
      expect(y0).toBeCloseTo(0, 6);
      expect(x1).toBeCloseTo(3, 6);
      expect(y1).toBeCloseTo(2, 6);
    }
  });
  it("grows outward for the bleed", () => {
    const [x0, y0, x1, y1] = extents(labelOutline("oval", 3, 2, 0.04));
    expect([x0, y0, x1, y1].map((v) => Number(v.toFixed(4)))).toEqual([
      -0.04, -0.04, 3.04, 2.04,
    ]);
  });
  it("keeps every ellipse point on the ellipse, with short steps", () => {
    const pts = labelOutline("circle", 2, 2);
    for (const [x, y] of pts) {
      expect(Math.hypot(x - 1, y - 1)).toBeCloseTo(1, 6);
    }
    for (let i = 1; i < pts.length; i++) {
      const step = Math.hypot(
        pts[i][0] - pts[i - 1][0],
        pts[i][1] - pts[i - 1][1],
      );
      expect(step).toBeLessThanOrEqual(0.3 / 25.4 + 1e-9);
    }
  });
});

describe("placeOutline", () => {
  const rect = labelOutline("rectangle", 3, 2);
  it("moves a label to its spot on the page", () => {
    const placed = placeOutline(
      rect,
      { x: 1, y: 2, w: 3, h: 2, rotated: false },
      {
        ox: 0.5,
        oy: 0.5,
      },
    );
    expect(extents(placed)).toEqual([1.5, 2.5, 4.5, 4.5]);
  });
  it("turns a rotated label 90° clockwise into its footprint", () => {
    const placed = placeOutline(
      rect,
      { x: 1, y: 2, w: 2, h: 3, rotated: true },
      {
        ox: 0,
        oy: 0,
      },
    );
    const [x0, y0, x1, y1] = extents(placed);
    expect([x0, y0, x1, y1].map((v) => Number(v.toFixed(6)))).toEqual([
      1, 2, 3, 5,
    ]);
  });
});
