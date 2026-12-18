import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { printLayout } from "./line-layout";
import {
  clampPlanilla,
  maxGapKeeping,
  originalPlanilla,
  planillaAdjustName,
  planillaAdjustSchema,
  planillaAdjustText,
  withPlanilla,
} from "./planilla-adjust";

const digital = DEFAULT_SETTINGS.digital;
// 2 × 2 in squares: 4 across, 7 down on the portrait planilla (2 mm gaps).
const config = {
  shape: "rectangle" as const,
  widthIn: 2,
  heightIn: 2,
  labels: 280,
};

describe("planilla corrections", () => {
  it("starts from the line's space and today's bleed, at most half the space", () => {
    expect(originalPlanilla(digital)).toEqual({
      gapMm: digital.labelGapMm,
      bleedMm: Math.min(digital.bleedMm, digital.labelGapMm / 2),
    });
    expect(
      originalPlanilla({ ...digital, labelGapMm: 1, bleedMm: 2 }).bleedMm,
    ).toBe(0.5);
  });

  it("keeps the bleed within half the space, and the space within limits", () => {
    expect(clampPlanilla({ gapMm: 4, bleedMm: 3 })).toEqual({
      gapMm: 4,
      bleedMm: 2,
    });
    expect(clampPlanilla({ gapMm: -1, bleedMm: 1 })).toEqual({
      gapMm: 0,
      bleedMm: 0,
    });
    expect(clampPlanilla({ gapMm: 99, bleedMm: 99 }).gapMm).toBe(25);
  });

  it("refuses a bleed over half the space", () => {
    expect(
      planillaAdjustSchema.safeParse({ gapMm: 4, bleedMm: 2 }).success,
    ).toBe(true);
    expect(
      planillaAdjustSchema.safeParse({ gapMm: 4, bleedMm: 2.5 }).success,
    ).toBe(false);
  });

  it("finds the widest space that still fits as many labels", () => {
    const base = printLayout(config, digital).perSheet;
    const room = maxGapKeeping(config, digital);
    expect(room).toBeGreaterThan(digital.labelGapMm);
    expect(
      printLayout(config, withPlanilla(digital, { gapMm: room, bleedMm: 0 }))
        .perSheet,
    ).toBe(base);
    expect(
      printLayout(
        config,
        withPlanilla(digital, { gapMm: room + 0.25, bleedMm: 0 }),
      ).perSheet,
    ).toBeLessThan(base);
  });

  it("spreads the labels with the space, and the cut follows", () => {
    const wide = printLayout(
      config,
      withPlanilla(digital, { gapMm: 6, bleedMm: 3 }),
    );
    const [a, b] = wide.placements;
    expect(b.x - (a.x + a.w)).toBeCloseTo(6 / 25.4, 6);
  });

  it("describes and names a correction", () => {
    expect(planillaAdjustText({ gapMm: 4, bleedMm: 2 })).toBe(
      "Separación 4 mm · sangrado 2 mm",
    );
    expect(planillaAdjustName({ gapMm: 4.5, bleedMm: 2.25 })).toBe(
      " ajuste G4.5 S2.25",
    );
  });
});

describe("registration marks", () => {
  it("warns only when a label's outline, with its bleed, comes near a mark", async () => {
    const { bleedNearMarks } = await import("./line-layout");
    // The labels packed into the printable area's corner (as the layout
    // placed them before it centered them).
    const atCorner = (l: ReturnType<typeof printLayout>) => {
      const [first] = l.placements;
      return {
        ...l,
        placements: l.placements.map((p) => ({
          ...p,
          x: p.x - first.x,
          y: p.y - first.y,
        })),
      };
    };
    const packed = atCorner(printLayout(config, digital));
    // Square corners sit ~4 mm from the top-left mark diagonally.
    expect(bleedNearMarks(packed, config, 1 / 25.4)).toBe(false);
    expect(bleedNearMarks(packed, config, 3 / 25.4)).toBe(true);
    // An oval of the same box keeps its curve far from the corner.
    const oval = { ...config, shape: "oval" as const };
    expect(
      bleedNearMarks(atCorner(printLayout(oval, digital)), oval, 3 / 25.4),
    ).toBe(false);
    // Centered, the spare space keeps the same squares clear of the marks.
    expect(bleedNearMarks(printLayout(config, digital), config, 3 / 25.4)).toBe(
      false,
    );
  });
});

describe("review fixes", () => {
  it("rounds half of a quarter space down, so it can be saved", () => {
    const a = clampPlanilla({ gapMm: 4.75, bleedMm: 99 });
    expect(a).toEqual({ gapMm: 4.75, bleedMm: 2.37 });
    expect(planillaAdjustSchema.safeParse(a).success).toBe(true);
  });

  it("keeps a line's odd space exact when only the bleed changes", () => {
    const odd = { ...digital, labelGapMm: 1.5875 };
    const a = clampPlanilla({ ...originalPlanilla(odd), bleedMm: 0.25 });
    expect(a.gapMm).toBe(1.5875);
    const parsed = planillaAdjustSchema.safeParse(a);
    expect(parsed.success && parsed.data.gapMm).toBe(1.5875);
    // No free space is invented by rounding.
    expect(maxGapKeeping(config, odd)).toBeGreaterThanOrEqual(1.5875);
  });

  it("accepts the same spaces as Ajustes (up to 25 mm)", () => {
    expect(
      planillaAdjustSchema.safeParse({ gapMm: 20, bleedMm: 10 }).success,
    ).toBe(true);
  });

  it("counts the newest planilla version on the order page", async () => {
    const { printFacts } = await import("./facts");
    const line = {
      orderId: "o",
      position: 0,
      kind: "digital-label",
      printSpec: null,
      quantity: 1,
      config: {
        material: "satin-gloss",
        laminate: "none",
        shape: "rounded",
        widthIn: 3,
        heightIn: 2,
        unit: "in",
        labels: 500,
        design: {
          designFileId: "00000000-0000-4000-8000-000000000000",
          fileName: "logo.pdf",
          format: "pdf",
        },
      },
    };
    const settings = { digital, laser: DEFAULT_SETTINGS.laser };
    const original = printFacts(line, settings);
    const wide = printFacts(
      { ...line, planilla: { version: 1, adjust: { gapMm: 25, bleedMm: 1 } } },
      settings,
    );
    expect(
      original?.ok && original.kind === "digital" && original.version,
    ).toBe(0);
    if (!original?.ok || !wide?.ok) throw new Error("no facts");
    expect(wide.kind === "digital" && wide.version).toBe(1);
    expect(wide.perSheet).toBeLessThan(original.perSheet);
    expect(wide.sheets).toBeGreaterThan(original.sheets);
  });
});
