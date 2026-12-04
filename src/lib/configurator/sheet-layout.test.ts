import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  DEFAULT_SHEET_SPEC,
  LABEL_GAP_IN,
  PRINTABLE_IN,
  digitalSheetSpec,
  layoutSheet,
} from "./sheet-layout";

describe("layoutSheet", () => {
  it.each([
    [4.25, 3.687, 8],
    [3, 2, 21],
    [2, 2, 28],
    [1, 1, 126],
    [4, 6, 4],
    [5.15, 1.85, 15],
    [12, 0.7, 12],
    [0.5, 0.5, 459],
    [0.5, 2, 127],
  ])("fits %s × %s in → %s per sheet", (w, h, n) => {
    expect(layoutSheet(w, h).perSheet).toBe(n);
  });

  it("matches the workbook's own example (2 columns × 4 rows)", () => {
    expect(layoutSheet(4.25, 3.687)).toMatchObject({
      option: 1,
      orientation: "portrait",
      cols: 2,
      rows: 4,
      cols2: 0,
    });
  });

  it("turns the label when that fits more", () => {
    expect(layoutSheet(5.15, 1.85)).toMatchObject({
      option: 2,
      cols: 5,
      rows: 3,
      cols2: 0,
      rows2: 8,
    });
  });

  it("turns the sheet and fills the leftover strip with rotated labels", () => {
    expect(layoutSheet(0.5, 2)).toMatchObject({
      perSheet: 127,
      option: 4,
      orientation: "landscape",
      area: { width: PRINTABLE_IN.height, height: PRINTABLE_IN.width },
      cols: 7,
      rows: 17,
      cols2: 2,
      rows2: 4,
    });
  });

  it("returns an empty layout when the label does not fit", () => {
    const layout = layoutSheet(10.5, 16);
    expect(layout.perSheet).toBe(0);
    expect(layout.placements).toEqual([]);
    expect(layout.usage).toBe(0);
  });

  it("places a label that only fits when turned", () => {
    const layout = layoutSheet(15, 9);
    expect(layout.perSheet).toBe(1);
    expect(layout.placements[0]).toMatchObject({ w: 9, h: 15, rotated: true });
  });

  it("reports the share of the printable area used", () => {
    expect(layoutSheet(3, 2).usage).toBeCloseTo(
      (21 * 6) / (PRINTABLE_IN.width * PRINTABLE_IN.height),
      10,
    );
  });

  it("places every label inside the printable area without overlaps", () => {
    const eps = 1e-9;
    const sizes = [
      [4.25, 3.687],
      [3, 2],
      [1, 1],
      [5.15, 1.85],
      [12, 0.7],
      [15, 9],
      [0.5, 2],
      [2.5, 1.75],
    ] as const;
    for (const [w, h] of sizes) {
      const layout = layoutSheet(w, h);
      const { placements, area } = layout;
      expect(placements).toHaveLength(layout.perSheet);
      for (const p of placements) {
        expect(p.x).toBeGreaterThanOrEqual(-eps);
        expect(p.y).toBeGreaterThanOrEqual(-eps);
        expect(p.x + p.w).toBeLessThanOrEqual(area.width + eps);
        expect(p.y + p.h).toBeLessThanOrEqual(area.height + eps);
        expect(p.rotated ? [p.h, p.w] : [p.w, p.h]).toEqual([w, h]);
      }
      for (let i = 0; i < placements.length; i++) {
        for (let j = i + 1; j < placements.length; j++) {
          const a = placements[i];
          const b = placements[j];
          const apart =
            a.x + a.w + LABEL_GAP_IN <= b.x + eps ||
            b.x + b.w + LABEL_GAP_IN <= a.x + eps ||
            a.y + a.h + LABEL_GAP_IN <= b.y + eps ||
            b.y + b.h + LABEL_GAP_IN <= a.y + eps;
          expect(apart, `${w}×${h}: ${i} vs ${j}`).toBe(true);
        }
      }
    }
  });
});

describe("sheet spec from settings", () => {
  it("the default settings give exactly the workbook's sheet", () => {
    expect(digitalSheetSpec(DEFAULT_SETTINGS.digital)).toEqual(
      DEFAULT_SHEET_SPEC,
    );
    expect(DEFAULT_SHEET_SPEC).toEqual({
      printable: PRINTABLE_IN,
      gapIn: LABEL_GAP_IN,
    });
  });

  it("bigger margins or gaps fit fewer labels", () => {
    const base = layoutSheet(2, 2).perSheet;
    const wide = digitalSheetSpec({
      ...DEFAULT_SETTINGS.digital,
      sheetMarginXIn: 1.5,
    });
    const gap = digitalSheetSpec({
      ...DEFAULT_SETTINGS.digital,
      labelGapMm: 10,
    });
    expect(layoutSheet(2, 2, wide).perSheet).toBeLessThan(base);
    expect(layoutSheet(2, 2, gap).perSheet).toBeLessThan(base);
  });
});
