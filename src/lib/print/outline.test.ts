import { describe, expect, it } from "vitest";
import { labelOutline, placeOutline, reachOutline } from "./outline";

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

describe("reachOutline (laser bleed, a reach per side)", () => {
  it("grows each side by its own reach", () => {
    const reach = { left: 0.04, top: 0, right: 0.02, bottom: 0.08 };
    for (const r of [0, 0.06]) {
      const [x0, y0, x1, y1] = extents(reachOutline(3, 1, reach, r));
      expect([x0, y0, x1, y1].map((v) => Number(v.toFixed(4)))).toEqual([
        -0.04, 0, 3.02, 1.08,
      ]);
    }
  });

  it("is the rounded outline grown evenly when every reach is the same", () => {
    const even = { left: 0.03, top: 0.03, right: 0.03, bottom: 0.03 };
    const a = reachOutline(3, 1, even, 0.06);
    const b = labelOutline("rounded", 3, 1, 0.03, undefined, 0.06);
    expect(extents(a)).toEqual(extents(b));
    // Every corner point is r + reach from its corner's center.
    for (const [x, y] of a.filter(([x, y]) => x < 0.06 && y < 0.06)) {
      expect(Math.hypot(x - 0.06, y - 0.06)).toBeCloseTo(0.09, 6);
    }
  });

  it("follows the label's curve when rows touch (no reach up or down)", () => {
    // Bleed only to the sides: the corner keeps its center and grows
    // sideways, so it meets the top exactly where the label's own curve
    // does, instead of a circle slid sideways cutting a straight line.
    const reach = { left: 0.04, top: 0, right: 0.04, bottom: 0 };
    const r = 0.06;
    const pts = reachOutline(3, 1, reach, r);
    const topLeft = pts.filter(([x, y]) => x < r && y < r);
    for (const [x, y] of topLeft) {
      const nx = (x - r) / (r + 0.04);
      const ny = (y - r) / r;
      expect(Math.hypot(nx, ny)).toBeCloseTo(1, 6);
    }
    // It reaches the top only above the corner's center, like the label.
    const onTop = pts.filter(([, y]) => Math.abs(y) < 1e-9);
    expect(Math.min(...onTop.map(([x]) => x))).toBeCloseTo(r, 6);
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
