import { describe, expect, it } from "vitest";
import {
  findBlankBorder,
  frameWidthText,
  printedBorderMm,
  whiteFrameMm,
} from "./blank-border";

type Rgba = [number, number, number, number];
const WHITE: Rgba = [255, 255, 255, 255];
const CLEAR: Rgba = [0, 0, 0, 0];
const INK: Rgba = [20, 20, 20, 255];

/** A w×h image of `bg` with an `ink` rectangle [x0, x1) × [y0, y1). */
function image(
  w: number,
  h: number,
  rect: { x0: number; x1: number; y0: number; y1: number } | null,
  bg: Rgba = WHITE,
) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside =
        rect && x >= rect.x0 && x < rect.x1 && y >= rect.y0 && y < rect.y1;
      data.set(inside ? INK : bg, (y * w + x) * 4);
    }
  }
  return data;
}

describe("findBlankBorder", () => {
  it("measures a white frame on each side", () => {
    const data = image(100, 50, { x0: 10, x1: 95, y0: 5, y1: 40 });
    expect(findBlankBorder(data, 100, 50)).toEqual({
      top: 5 / 50,
      right: 5 / 100,
      bottom: 10 / 50,
      left: 10 / 100,
    });
  });

  it("counts transparent pixels as blank", () => {
    const data = image(40, 40, { x0: 4, x1: 36, y0: 4, y1: 36 }, CLEAR);
    expect(findBlankBorder(data, 40, 40)).toEqual({
      top: 0.1,
      right: 0.1,
      bottom: 0.1,
      left: 0.1,
    });
  });

  it("finds nothing when the art reaches the edges", () => {
    const data = image(30, 20, { x0: 0, x1: 30, y0: 0, y1: 20 });
    expect(findBlankBorder(data, 30, 20)).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
  });

  it("ignores a stray near-white speck in a blank row", () => {
    const w = 1000;
    const data = image(w, 10, { x0: 0, x1: w, y0: 1, y1: 10 });
    data.set([200, 200, 200, 255], 500 * 4); // one speck in row 0
    expect(findBlankBorder(data, w, 10)?.top).toBeCloseTo(0.1);
  });

  it("stays inside the image when a thin rule is the only ink", () => {
    // Row noise allowance 0, column allowance 1: the rule's row has ink but
    // every column reads blank.
    const w = 300;
    const h = 800;
    const data = image(w, h, { x0: 0, x1: w, y0: 400, y1: 401 });
    expect(findBlankBorder(data, w, h)).toBeNull();
  });

  it("returns null for an all-blank image", () => {
    expect(findBlankBorder(image(10, 10, null), 10, 10)).toBeNull();
  });
});

describe("printedBorderMm", () => {
  const frame = { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 };

  it("is the frame at full size when the label has the design's shape", () => {
    const mm = printedBorderMm(frame, { widthPx: 400, heightPx: 200 }, 4, 2);
    expect(mm.left).toBeCloseTo(0.2 * 25.4);
    expect(mm.top).toBeCloseTo(0.1 * 25.4);
  });

  it("trims the overflowing axis (cover fit)", () => {
    // 2:1 design on a 2×2 label: drawn 4×2, 1 in trimmed each side.
    const mm = printedBorderMm(frame, { widthPx: 400, heightPx: 200 }, 2, 2);
    expect(mm.left).toBe(0);
    expect(mm.right).toBe(0);
    expect(mm.top).toBeCloseTo(0.1 * 25.4);
  });
});

describe("whiteFrameMm", () => {
  it("warns only when all four sides show a border", () => {
    expect(whiteFrameMm({ top: 3, right: 3.2, bottom: 3, left: 6 })).toEqual({
      min: 3,
      max: 6,
    });
    expect(whiteFrameMm({ top: 3, right: 0, bottom: 3, left: 3 })).toBeNull();
    expect(whiteFrameMm({ top: 0.3, right: 3, bottom: 3, left: 3 })).toBeNull();
  });
});

describe("frameWidthText", () => {
  it("says one size or a range in whole mm", () => {
    expect(frameWidthText({ min: 3.1, max: 3.4 })).toBe("de 3 mm");
    expect(frameWidthText({ min: 2.6, max: 6.1 })).toBe("de 3 a 6 mm");
    expect(frameWidthText({ min: 0.6, max: 0.7 })).toBe("de 1 mm");
  });
});
