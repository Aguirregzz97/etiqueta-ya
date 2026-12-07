import { describe, expect, it } from "vitest";
import {
  MARK_SPAN_UNITS,
  arrowIn,
  markCentersIn,
  pageIn,
  toCutter,
} from "./frame";

const mm = (v: number) => v / 25.4;

describe("toCutter", () => {
  it("maps a landscape page like the plugin (example 3, PD12,644)", () => {
    expect(toCutter(mm(421.5), mm(26.1), "landscape")).toEqual([12, 644]);
  });
  it("puts the marks at the frame's corners", () => {
    for (const o of ["landscape", "portrait"] as const) {
      const pts = markCentersIn(o).map(([x, y]) => toCutter(x, y, o));
      const xs = pts.map((p) => p[0]).sort((a, b) => a - b);
      const ys = pts.map((p) => p[1]).sort((a, b) => a - b);
      expect([xs[0], xs[3]]).toEqual([0, MARK_SPAN_UNITS.x]);
      expect([ys[0], ys[3]]).toEqual([0, MARK_SPAN_UNITS.y]);
    }
  });
  it("treats portrait as the landscape frame turned 90° clockwise", () => {
    // A landscape point (x, y) is the portrait point (11 − y, x).
    const [lx, ly] = [mm(100), mm(50)];
    expect(toCutter(11 - ly, lx, "portrait")).toEqual(
      toCutter(lx, ly, "landscape"),
    );
  });
});

describe("pageIn and the arrow", () => {
  it("sizes the page by orientation", () => {
    expect(pageIn("portrait")).toEqual({ width: 11, height: 17 });
    expect(pageIn("landscape")).toEqual({ width: 17, height: 11 });
  });
  it("draws the arrow beside the mark at the far end of the cutter's X", () => {
    // Landscape: right of the top-left mark, pointing left.
    const l = arrowIn("landscape");
    expect(l.head[0]).toBeLessThan(l.tail[0]);
    expect(l.head[1]).toBeCloseTo(mm(10));
    // Portrait: below the top-right mark, pointing up.
    const p = arrowIn("portrait");
    expect(p.head[1]).toBeLessThan(p.tail[1]);
    expect(p.head[0]).toBeCloseTo(11 - mm(10));
  });
});
