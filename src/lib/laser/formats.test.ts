// src/lib/laser/formats.test.ts
import { describe, expect, it } from "vitest";
import {
  LASER_FORMATS,
  LETTER_IN,
  findLaserFormat,
  formatInches,
  labelRects,
} from "./formats";

const EPS = 1e-9;

describe("LASER_FORMATS", () => {
  it("lists the six formats in order", () => {
    expect(LASER_FORMATS.map((f) => f.id)).toEqual([
      "1",
      "2",
      "6",
      "10",
      "14",
      "30",
    ]);
  });

  it.each(LASER_FORMATS)("format $id: grid matches perSheet and id", (f) => {
    expect(f.cols * f.rows).toBe(f.perSheet);
    expect(String(f.perSheet)).toBe(f.id);
    expect(labelRects(f)).toHaveLength(f.perSheet);
  });

  it.each(LASER_FORMATS)("format $id: every label fits on Letter", (f) => {
    for (const r of labelRects(f)) {
      expect(r.x).toBeGreaterThanOrEqual(-EPS);
      expect(r.y).toBeGreaterThanOrEqual(-EPS);
      expect(r.x + r.w).toBeLessThanOrEqual(LETTER_IN.width + EPS);
      expect(r.y + r.h).toBeLessThanOrEqual(LETTER_IN.height + EPS);
    }
  });

  it.each(LASER_FORMATS)("format $id: labels never overlap", (f) => {
    const rects = labelRects(f);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(overlapX <= EPS || overlapY <= EPS).toBe(true);
      }
    }
  });

  it("places 30-up labels on the Avery 5160 grid", () => {
    const rects = labelRects(findLaserFormat("30")!);
    expect(rects[0]).toEqual({ x: 0.1875, y: 0.5, w: 2.625, h: 1 });
    expect(rects[1].x).toBeCloseTo(0.1875 + 2.625 + 0.125, 12);
    expect(rects[3].y).toBeCloseTo(1.5, 12);
  });
});

describe("findLaserFormat", () => {
  it("finds by id and returns undefined otherwise", () => {
    expect(findLaserFormat("10")?.perSheet).toBe(10);
    expect(findLaserFormat("7")).toBeUndefined();
  });
});

describe("formatInches", () => {
  it("keeps up to two decimals", () => {
    expect(formatInches(4)).toBe("4");
    expect(formatInches(10 / 3)).toBe("3.33");
    expect(formatInches(2.625)).toBe("2.63");
    expect(formatInches(8.5)).toBe("8.5");
  });
});
