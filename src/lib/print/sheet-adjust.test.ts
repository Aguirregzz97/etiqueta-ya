import { describe, expect, it } from "vitest";
import { findLaserFormat, labelRects } from "@/lib/laser/formats";
import {
  BLEED_SAMPLE_IN,
  NO_ADJUST,
  bleedPieces,
  curvedCut,
  fitRect,
  RING_BAND_IN,
  radialBleed,
  radialBleedBands,
  adjustText,
  adjustedLabels,
  sheetAdjustSchema,
  touchingLabels,
  touchingLabelsText,
} from "./sheet-adjust";

const IN = 25.4;

describe("adjustedLabels", () => {
  it("is the die cuts when nothing changes", () => {
    const format = findLaserFormat("30")!;
    const labels = adjustedLabels(format, NO_ADJUST);
    expect(labels.map(({ x, y }) => ({ x, y }))).toEqual(
      labelRects(format).map(({ x, y }) => ({ x, y })),
    );
    for (const l of labels)
      expect(l.reach).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
  });

  it("moves every label right and up", () => {
    const format = findLaserFormat("80")!;
    const [first] = adjustedLabels(format, {
      offsetXMm: 0.5 * IN,
      offsetYMm: -0.25 * IN,
      bleedMm: 0,
    });
    const [die] = labelRects(format);
    expect(first.x).toBeCloseTo(die.x + 0.5);
    expect(first.y).toBeCloseTo(die.y - 0.25);
  });

  it("bleeds into gaps only halfway, and fully toward the paper's edge", () => {
    // 80 per sheet: 0.25 in between columns, none between rows.
    const format = findLaserFormat("80")!;
    const labels = adjustedLabels(format, {
      offsetXMm: 0,
      offsetYMm: 0,
      bleedMm: 0.2 * IN,
    });
    const topLeft = labels[0];
    expect(topLeft.reach.left).toBeCloseTo(0.2);
    expect(topLeft.reach.top).toBeCloseTo(0.2);
    expect(topLeft.reach.right).toBeCloseTo(0.125);
    expect(topLeft.reach.bottom).toBe(0);
    const inner = labels[format.cols + 1];
    expect(inner.reach.top).toBe(0);
    expect(inner.reach.left).toBeCloseTo(0.125);
  });

  it("never bleeds past the paper", () => {
    const format = findLaserFormat("1")!;
    const [only] = adjustedLabels(format, {
      offsetXMm: -5,
      offsetYMm: 0,
      bleedMm: 2,
    });
    expect(only.reach.left).toBe(0);
  });
});

describe("touchingLabels", () => {
  it("says where labels touch, so the bleed can't go between them", () => {
    const f = (id: string) => findLaserFormat(id)!;
    // 30, 80 and 84 per sheet: rows touch, columns have a gap.
    for (const id of ["30", "80", "84"]) {
      expect(touchingLabels(f(id))).toBe("rows");
      expect(touchingLabelsText(f(id))).toContain("las filas se tocan");
    }
    expect(touchingLabels(f("50"))).toBe("both");
    // One label per sheet: nothing to touch.
    expect(touchingLabels(f("1"))).toBeNull();
    expect(touchingLabelsText(f("1"))).toBe("");
    // A gap typed in Ajustes too small to bleed into still touches; a real
    // one (half a millimetre) doesn't.
    expect(touchingLabels({ ...f("30"), gapYIn: 0.001 })).toBe("rows");
    expect(touchingLabels({ ...f("30"), gapYIn: 0.5 / IN })).toBeNull();
  });

  it("bleeds between rows exactly when the note says they don't touch", () => {
    const tiny = { ...findLaserFormat("30")!, gapYIn: 0.2 / IN };
    const roomy = { ...findLaserFormat("30")!, gapYIn: 1 / IN };
    const between = (f: typeof tiny) =>
      adjustedLabels(f, { ...NO_ADJUST, bleedMm: 1 })[f.cols].reach.top;
    // 0.2 mm: "las filas se tocan", and no bleed between them.
    expect(touchingLabels(tiny)).toBe("rows");
    expect(between(tiny)).toBe(0);
    // 1 mm: half of it toward each row.
    expect(touchingLabels(roomy)).toBeNull();
    expect(between(roomy)).toBeCloseTo(0.5 / IN, 9);
  });

  it("gives touching rows no bleed between them, only at the sheet's top and bottom", () => {
    const format = findLaserFormat("30")!;
    const labels = adjustedLabels(format, { ...NO_ADJUST, bleedMm: 1 });
    const first = labels[0];
    const middle = labels[format.cols * 2];
    expect(first.reach.top).toBeCloseTo(1 / IN, 6);
    expect(first.reach.bottom).toBe(0);
    expect(middle.reach.top).toBe(0);
    expect(middle.reach.bottom).toBe(0);
    // Sideways there's a gap: half of it, or the whole bleed if smaller.
    expect(middle.reach.right).toBeCloseTo(
      Math.min(1 / IN, format.gapXIn / 2),
      6,
    );
  });
});

describe("sheetAdjustSchema", () => {
  it("rounds to hundredths and refuses big moves", () => {
    expect(
      sheetAdjustSchema.parse({ offsetXMm: 0.333, offsetYMm: 0, bleedMm: 1 }),
    ).toEqual({ offsetXMm: 0.33, offsetYMm: 0, bleedMm: 1 });
    expect(
      sheetAdjustSchema.safeParse({ offsetXMm: 6, offsetYMm: 0, bleedMm: 0 })
        .success,
    ).toBe(false);
    expect(
      sheetAdjustSchema.safeParse({ offsetXMm: 0, offsetYMm: 0, bleedMm: -1 })
        .success,
    ).toBe(false);
  });
});

describe("adjustText", () => {
  it("reads as arrows", () => {
    expect(adjustText(NO_ADJUST)).toBe("Sin cambios");
    expect(
      adjustText({ offsetXMm: -0.5, offsetYMm: 0.25, bleedMm: 0.75 }),
    ).toBe("← 0.5 mm · ↓ 0.25 mm · sangrado 0.75 mm");
  });
});

describe("bleedPieces", () => {
  const reach = { lowX: 0.04, highX: 0.04, lowY: 0.04, highY: 0.04 };

  it("stretches the strip at the cut over the bleed, on every side and corner", () => {
    // A design that fills the 2 × 1 label exactly.
    const pieces = bleedPieces({ x: 0, y: 0, w: 2, h: 1 }, 2, 1, reach);
    expect(pieces).toHaveLength(8);
    const left = pieces.find((p) => p.clip.x < 0 && p.clip.y === 0)!;
    expect(left.clip).toEqual({ x: -0.04, y: 0, w: 0.04, h: 1 });
    // Its first BLEED_SAMPLE_IN (at the cut) now spans the bleed and back to it.
    const k = left.target.w / 2;
    expect(left.target.x).toBeCloseTo(-0.04);
    expect(left.target.x + BLEED_SAMPLE_IN * k).toBeCloseTo(BLEED_SAMPLE_IN);
    expect(left.target.y).toBe(0);
    expect(left.target.h).toBe(1);
    const right = pieces.find((p) => p.clip.x === 2 && p.clip.y === 0)!;
    const kr = right.target.w / 2;
    // The design's right end lands on the bleed's outer edge.
    expect(right.target.x + right.target.w).toBeCloseTo(2.04);
    expect(right.target.x + (2 - BLEED_SAMPLE_IN) * kr).toBeCloseTo(
      2 - BLEED_SAMPLE_IN,
    );
  });

  it("adds nothing where the design doesn't reach the cut", () => {
    // Whole and centered: white bands left and right.
    const pieces = bleedPieces({ x: 0.5, y: 0, w: 1, h: 1 }, 2, 1, reach);
    expect(pieces.every((p) => p.clip.x >= 0 && p.clip.x + p.clip.w <= 2)).toBe(
      true,
    );
    expect(pieces).toHaveLength(2);
  });

  it("shows the real design where it already continues past the cut", () => {
    // Cropped top and bottom by a lot: only the sides are stretched.
    const pieces = bleedPieces({ x: 0, y: -0.5, w: 2, h: 2 }, 2, 1, reach);
    expect(pieces.every((p) => p.target.h === 2 && p.target.y === -0.5)).toBe(
      true,
    );
    // Cropped by less than the bleed: the real design stays, the rest is
    // stretched from the design's own edge.
    const slight = bleedPieces({ x: -0.01, y: 0, w: 2.02, h: 1 }, 2, 1, reach);
    expect(slight).toHaveLength(8);
    const left = slight.find((p) => p.clip.x < 0 && p.clip.y === 0)!;
    expect(left.clip.x).toBeCloseTo(-0.04);
    expect(left.clip.x + left.clip.w).toBeCloseTo(-0.01);
    const k = left.target.w / 2.02;
    expect(left.target.x).toBeCloseTo(-0.04);
    // The design's edge strip ends where the design really ends + s.
    expect(left.target.x + BLEED_SAMPLE_IN * k).toBeCloseTo(
      -0.01 + BLEED_SAMPLE_IN,
    );
    const right = slight.find((p) => p.clip.x > 2 && p.clip.y === 0)!;
    expect(right.clip.x).toBeCloseTo(2.01);
    expect(right.target.x + right.target.w).toBeCloseTo(2.04);
  });

  it("is nothing without a bleed", () => {
    expect(
      bleedPieces({ x: 0, y: 0, w: 2, h: 1 }, 2, 1, {
        lowX: 0,
        highX: 0,
        lowY: 0,
        highY: 0,
      }),
    ).toEqual([]);
  });
});

describe("fitRect", () => {
  it("centers, filling or whole", () => {
    const box = { x: 0, y: 0, w: 2, h: 1 };
    expect(fitRect({ w: 1, h: 1 }, box, "contain")).toEqual({
      x: 0.5,
      y: 0,
      w: 1,
      h: 1,
    });
    expect(fitRect({ w: 1, h: 1 }, box, "cover")).toEqual({
      x: 0,
      y: -0.5,
      w: 2,
      h: 2,
    });
  });
});

describe("radialBleed (circles and ovals)", () => {
  const b = 3 / IN;
  it("only circles and ovals push their edge out", () => {
    expect(["circle", "oval"].every(curvedCut)).toBe(true);
    expect(["rectangle", "rounded"].some(curvedCut)).toBe(false);
  });

  it("moves the color at the cut out by the bleed, on both axes", () => {
    // A 2 × 1.4 in oval with its design exactly on the box.
    const design = { x: 0, y: 0, w: 2, h: 1.4 };
    const r = radialBleed(design, 2, 1.4, b);
    // The box's edges (where the oval's ends touch) land a bleed outside.
    expect(r.x).toBeCloseTo(-b, 9);
    expect(r.y).toBeCloseTo(-b, 9);
    expect(r.x + r.w).toBeCloseTo(2 + b, 9);
    expect(r.y + r.h).toBeCloseTo(1.4 + b, 9);
  });

  it("scales a cover-fitted design about the label's center", () => {
    // A wide design over a 2 in circle: cropped left and right.
    const design = { x: -0.5, y: 0, w: 3, h: 2 };
    const r = radialBleed(design, 2, 2, b);
    const k = (1 + b) / 1;
    expect(r.w).toBeCloseTo(3 * k, 9);
    expect(r.x + r.w / 2).toBeCloseTo(1, 9);
    expect(r.y + r.h / 2).toBeCloseTo(1, 9);
  });

  it("changes nothing without a bleed", () => {
    const design = { x: -0.5, y: 0, w: 3, h: 2 };
    expect(radialBleed(design, 2, 2, 0)).toEqual(design);
  });
});

describe("radialBleedBands (the ring past a curved cut)", () => {
  const design = { x: -0.5, y: 0, w: 3, h: 2 };
  it("fills the whole ring in bands no wider than RING_BAND_IN", () => {
    const b = 3 / IN;
    const bands = radialBleedBands(design, 2, 2, b);
    expect(bands[0].inner).toBe(0);
    expect(bands.at(-1)!.outer).toBeCloseTo(b, 12);
    for (const [i, band] of bands.entries()) {
      expect(band.outer - band.inner).toBeLessThanOrEqual(RING_BAND_IN + 1e-12);
      if (i > 0) expect(band.inner).toBeCloseTo(bands[i - 1].outer, 12);
    }
  });

  it("repeats only the design right at the cut, never a band further in", () => {
    // A circle of radius 1: band [inner, outer] shows the design from
    // radius r·(r + inner)/(r + outer) up to r, i.e. within one band of the cut.
    const r = 1;
    for (const band of radialBleedBands(design, 2, 2, 3 / IN)) {
      const k = band.target.w / design.w;
      const from = (r + band.inner) / k;
      expect(r - from).toBeLessThanOrEqual(RING_BAND_IN + 1e-12);
      // The cut itself lands on the band's outer edge.
      expect(r * k).toBeCloseTo(r + band.outer, 12);
    }
  });

  it("draws nothing extra without a bleed", () => {
    expect(radialBleedBands(design, 2, 2, 0)).toEqual([]);
  });
});
