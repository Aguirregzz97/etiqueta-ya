// src/lib/laser/formats.test.ts
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  LASER_FORMATS,
  LASER_FORMAT_IDS,
  LETTER_IN,
  findLaserFormat,
  formatInches,
  formatSize,
  prettyInches,
  labelRects,
  laserFormats,
  leftoverMarginsIn,
  runsOffSheet,
} from "./formats";

const EPS = 1e-9;

describe("LASER_FORMATS", () => {
  it("lists the owner's six formats in order", () => {
    expect(LASER_FORMATS.map((f) => f.id)).toEqual([
      "1",
      "2",
      "30",
      "50",
      "80",
      "84",
    ]);
    expect(LASER_FORMAT_IDS).toEqual(["1", "2", "30", "50", "80", "84"]);
  });

  it("has the owner's label sizes", () => {
    expect(
      LASER_FORMATS.map((f) => [f.id, f.labelWidthIn, f.labelHeightIn]),
    ).toEqual([
      ["1", 8.5, 11],
      ["2", 8.5, 5.5],
      ["30", 2.625, 1],
      ["50", 1.5, 1],
      ["80", 1.75, 0.5],
      ["84", 1.25, 0.75],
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

  it("places 80-up labels on the owner's measured grid", () => {
    const rects = labelRects(findLaserFormat("80")!);
    expect(rects[0]).toEqual({ x: 0.375, y: 0.5, w: 1.75, h: 0.5 });
    expect(rects[1].x).toBeCloseTo(0.375 + 1.75 + 0.25, 12);
    expect(rects[4].y).toBeCloseTo(1, 12);
  });

  it("centers every layout on the letter sheet", () => {
    for (const f of LASER_FORMATS) {
      const across = f.cols * f.labelWidthIn + (f.cols - 1) * f.gapXIn;
      const down = f.rows * f.labelHeightIn + (f.rows - 1) * f.gapYIn;
      expect(f.cols * f.rows).toBe(f.perSheet);
      // Equal margins on both sides, and nothing past the sheet.
      expect(LETTER_IN.width - across - f.marginLeftIn).toBeCloseTo(
        f.marginLeftIn,
        9,
      );
      expect(LETTER_IN.height - down - f.marginTopIn).toBeCloseTo(
        f.marginTopIn,
        9,
      );
    }
  });

  it("uses the owner's model numbers", () => {
    expect(LASER_FORMATS.map((f) => f.model)).toEqual([
      "2537",
      "2539",
      "0530",
      "5030",
      "2538",
      "2540",
    ]);
  });
});

describe("findLaserFormat", () => {
  it("finds by id and returns undefined otherwise", () => {
    expect(findLaserFormat("30")?.perSheet).toBe(30);
    expect(findLaserFormat("7")).toBeUndefined();
  });
});

describe("formatInches", () => {
  it("writes exact sizes as reduced fractions", () => {
    expect(formatInches(4)).toBe("4");
    expect(formatInches(10 / 3)).toBe("3 1/3");
    expect(formatInches(1 + 7 / 16)).toBe("1 7/16");
    expect(formatInches(8.5)).toBe("8 1/2");
    expect(formatInches(0.75)).toBe("3/4");
    expect(formatInches(1.75)).toBe("1 3/4");
    expect(formatInches(2.625)).toBe("2 5/8");
  });

  it("falls back to two decimals for other values", () => {
    expect(formatInches(0.123)).toBe("0.12");
    expect(formatInches(2.7)).toBe("2.7");
  });
});

describe("prettyInches and formatSize", () => {
  it("uses single-glyph fractions where they exist", () => {
    expect(prettyInches(8.5)).toBe("8½");
    expect(prettyInches(2.625)).toBe("2⅝");
    expect(prettyInches(0.5)).toBe("½");
    expect(prettyInches(11)).toBe("11");
    expect(prettyInches(1 + 7 / 16)).toBe("1 7/16");
    expect(prettyInches(2.7)).toBe("2.7");
  });

  it("writes a label size with the inch mark", () => {
    expect(formatSize(8.5, 11)).toBe("8½ × 11″");
    expect(formatSize(1.75, 0.5)).toBe("1¾ × ½″");
  });
});

describe("corner radius", () => {
  it("is square on gapless grids, where labels share edges", () => {
    for (const f of LASER_FORMATS) {
      if (f.gapXIn === 0 && f.gapYIn === 0 && f.perSheet > 1) {
        expect(f.cornerRadiusIn).toBe(0);
      }
    }
  });
});

it("applies saved layouts and keeps the defaults unchanged", () => {
  expect(laserFormats(DEFAULT_SETTINGS.laser)).toEqual(LASER_FORMATS);
  const formats = structuredClone(DEFAULT_SETTINGS.laser.formats);
  formats["30"] = {
    marginTopIn: 0.4,
    marginLeftIn: 0.2,
    gapXIn: 0.1,
    gapYIn: 0.05,
  };
  const f30 = laserFormats({ formats }).find((f) => f.id === "30")!;
  expect(labelRects(f30)[1]).toMatchObject({ x: 0.2 + 2.625 + 0.1, y: 0.4 });
  // Row offsets are summed in floating point, so compare with a tolerance.
  expect(labelRects(f30)[3].y).toBeCloseTo(0.4 + 1 + 0.05, 12);
});

describe("leftoverMarginsIn", () => {
  it("is what the top/left margin, labels and gaps leave on the sheet", () => {
    const f30 = LASER_FORMATS.find((f) => f.id === "30")!;
    expect(leftoverMarginsIn(f30)).toEqual({ bottom: 0.5, right: 0.1875 });
    const full = LASER_FORMATS.find((f) => f.id === "1")!;
    expect(leftoverMarginsIn(full)).toEqual({ bottom: 0, right: 0 });
  });
  it("goes negative when the labels run off the sheet", () => {
    const f30 = LASER_FORMATS.find((f) => f.id === "30")!;
    expect(leftoverMarginsIn({ ...f30, marginTopIn: 1.5 }).bottom).toBe(-0.5);
  });
});

describe("runsOffSheet", () => {
  it("uses the same tolerance as the settings rules", () => {
    expect(runsOffSheet(0)).toBe(false);
    expect(runsOffSheet(-1e-12)).toBe(false);
    expect(runsOffSheet(-3e-7)).toBe(true);
  });
});
