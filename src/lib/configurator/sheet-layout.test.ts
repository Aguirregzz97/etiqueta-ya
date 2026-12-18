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

  it("centers the labels in the printable area, splitting the spare space", () => {
    const edges = (w: number, h: number) => {
      const { placements: ps, area } = layoutSheet(w, h);
      return {
        left: Math.min(...ps.map((p) => p.x)),
        top: Math.min(...ps.map((p) => p.y)),
        right: area.width - Math.max(...ps.map((p) => p.x + p.w)),
        bottom: area.height - Math.max(...ps.map((p) => p.y + p.h)),
      };
    };
    // The SEMITA label (3.35 × 2.17 in): packed into the corner it sat ~1.5
    // mm from the cutter's top-left mark, with 22 mm spare on the right.
    for (const [w, h] of [
      [240.945 / 72, 155.905 / 72],
      [3, 2],
      [0.5, 2],
      [15, 9],
    ] as const) {
      const e = edges(w, h);
      expect(e.left, `${w}×${h}`).toBeCloseTo(e.right, 9);
      expect(e.top, `${w}×${h}`).toBeCloseTo(e.bottom, 9);
    }
    expect(edges(240.945 / 72, 155.905 / 72).left * 25.4).toBeCloseTo(11.2, 1);
  });
});

describe("keeping labels clear of the cutter's marks", () => {
  const spec = (clearanceMm: number, shape?: "rounded" | "circle") =>
    digitalSheetSpec(
      { ...DEFAULT_SETTINGS.digital, markClearanceMm: clearanceMm },
      shape,
    );
  const mm = (v: number) => v * 25.4;

  it("changes nothing when the labels are already far from the marks", () => {
    // SEMITA, centered: 14 mm from the nearest mark.
    const l = layoutSheet(240.945 / 72, 155.905 / 72, spec(5, "rounded"));
    expect(l).toMatchObject({ perSheet: 18, leftOutForMarks: 0, option: 1 });
    expect(mm(l.markGapIn)).toBeGreaterThan(14);
  });

  it("keeps ink at least the clearance away, even when the planilla is full", () => {
    // 3.785 × 2.17 in fills the planilla: packed as the macro puts it, the
    // corner labels sit 5.6 mm from three marks (4.6 with the bleed). Turning
    // the label fits 16 with room to spare, instead of leaving out 3 of 18.
    const before = layoutSheet(3.785, 2.17, spec(0, "rounded"));
    expect(before.perSheet).toBe(18);
    expect(mm(before.markGapIn)).toBeCloseTo(5.6, 1);
    const after = layoutSheet(3.785, 2.17, spec(5, "rounded"));
    expect(after.perSheet).toBe(16);
    // Clearance plus the widest bleed (half the 2 mm gap).
    expect(mm(after.markGapIn)).toBeGreaterThanOrEqual(5 + 1);
  });

  it("leaves out only the labels near a mark when no arrangement avoids it", () => {
    for (const [w, h] of [
      [1, 1],
      [2, 2],
      [0.5, 2],
      [3.785, 2.17],
    ] as const) {
      const free = layoutSheet(w, h, spec(0));
      const clear = layoutSheet(w, h, spec(5));
      expect(clear.perSheet).toBeLessThanOrEqual(free.perSheet);
      // At most the labels at the four corners.
      expect(clear.leftOutForMarks).toBeLessThanOrEqual(4);
      expect(clear.placements).toHaveLength(clear.perSheet);
      if (clear.perSheet > 0)
        expect(mm(clear.markGapIn)).toBeGreaterThanOrEqual(6 - 1e-6);
    }
  });

  it("never empties a planilla: a label that fills it keeps its spot", () => {
    // Every corner of a near-full-page label is near a mark.
    const big = layoutSheet(9.8, 15.8, spec(5, "rounded"));
    expect(big.perSheet).toBe(1);
    expect(big.leftOutForMarks).toBe(0);
  });

  it("keeps lines paid before centering exactly as they were laid out", () => {
    const legacy = digitalSheetSpec(
      {
        ...DEFAULT_SETTINGS.digital,
        markClearanceMm: 5,
        legacyLayout: true,
      },
      "rounded",
    );
    const l = layoutSheet(3.785, 2.17, legacy);
    // The macro's count and option, packed into the corner, no keep-out.
    expect(l).toMatchObject({ perSheet: 18, option: 1, leftOutForMarks: 0 });
    expect(Math.min(...l.placements.map((p) => p.x))).toBe(0);
    expect(Math.min(...l.placements.map((p) => p.y))).toBe(0);
  });

  it("measures circles by their curve, not their box", () => {
    // A circle's box corner can be near a mark while its edge isn't.
    const box = layoutSheet(2, 2, spec(5, "rounded"));
    const round = layoutSheet(2, 2, spec(5, "circle"));
    expect(round.perSheet).toBeGreaterThanOrEqual(box.perSheet);
    expect(round.markGapIn).toBeGreaterThan(box.markGapIn);
  });
});

describe("sheet spec from settings", () => {
  it("the default settings give exactly the workbook's sheet", () => {
    expect(digitalSheetSpec(DEFAULT_SETTINGS.digital)).toMatchObject(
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
