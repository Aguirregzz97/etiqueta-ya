import { describe, expect, it } from "vitest";
import { ZOOM_LEVELS, clampPan, stepZoom, zoomAt } from "./zoom";

describe("zoom", () => {
  it("steps by 50 % from 100 % to 400 % and stops at the ends", () => {
    expect(ZOOM_LEVELS).toEqual([1, 1.5, 2, 2.5, 3, 3.5, 4]);
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(1.5, 1)).toBe(2);
    expect(stepZoom(3.5, 1)).toBe(4);
    expect(stepZoom(4, 1)).toBe(4);
    expect(stepZoom(2, -1)).toBe(1.5);
    expect(stepZoom(1, -1)).toBe(1);
  });

  it("keeps the sheet covering the view", () => {
    // At 2× the content is 800 × 600 in a 400 × 300 view: x in [-400, 0].
    expect(clampPan({ zoom: 2, x: 50, y: 10 }, 400, 300)).toEqual({
      zoom: 2,
      x: 0,
      y: 0,
    });
    expect(clampPan({ zoom: 2, x: -999, y: -999 }, 400, 300)).toEqual({
      zoom: 2,
      x: -400,
      y: -300,
    });
    expect(clampPan({ zoom: 1, x: -20, y: 5 }, 400, 300)).toEqual({
      zoom: 1,
      x: 0,
      y: 0,
    });
  });

  it("keeps the point under the pointer when zooming", () => {
    const v = zoomAt({ zoom: 1, x: 0, y: 0 }, 2, 100, 50, 400, 300);
    // The content point under (100, 50) was (100, 50); at 2× it sits at
    // 200 + x, so x = -100 (and y = -50).
    expect(v).toEqual({ zoom: 2, x: -100, y: -50 });
    // And back out lands at the origin.
    expect(zoomAt(v, 1, 100, 50, 400, 300)).toEqual({ zoom: 1, x: 0, y: 0 });
  });
});
