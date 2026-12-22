import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  MAX_SHRINK,
  MIN_SAVING,
  cheaperSize,
  labelsLostToMarks,
} from "./planilla-tips";
import { quoteOrder } from "./pricing";

const digital = DEFAULT_SETTINGS.digital;
const FX = 20;
const base = {
  material: "bopp-white" as const,
  laminate: "matte" as const,
  shape: "rounded" as const,
  labels: 1000,
};

describe("cheaperSize", () => {
  it("finds a barely smaller size with more per planilla (the SEMITA label)", () => {
    const config = { ...base, widthIn: 3.785, heightIn: 2.17 };
    const q = quoteOrder(config, FX, digital);
    const c = cheaperSize(config, q, FX, digital);
    expect(c).not.toBeNull();
    expect(c!.perSheet).toBeGreaterThan(q.perSheet);
    expect(c!.widthIn).toBeLessThan(config.widthIn);
    expect(c!.heightIn).toBeLessThan(config.heightIn);
    expect(c!.shrink).toBeLessThanOrEqual(MAX_SHRINK + 1e-9);
    expect(c!.saving).toBeGreaterThanOrEqual(q.total * MIN_SAVING);
    // What it promises is what the quote at that size says.
    const at = quoteOrder({ ...config, ...c! }, FX, digital);
    expect(at.total).toBe(c!.total);
    expect(at.perSheet).toBe(c!.perSheet);
  });

  it("keeps the proportion, within rounding to a hundredth", () => {
    for (let w = 1; w <= 5; w += 0.25) {
      for (let h = 1; h <= 4; h += 0.25) {
        const config = { ...base, widthIn: w, heightIn: h };
        const c = cheaperSize(
          config,
          quoteOrder(config, FX, digital),
          FX,
          digital,
        );
        if (!c) continue;
        expect(Math.abs(c.widthIn / w - c.heightIn / h)).toBeLessThan(
          0.01 / Math.min(w, h) + 1e-9,
        );
      }
    }
  });

  it("circles stay circles", () => {
    for (let d = 1; d <= 5; d += 0.05) {
      const config = {
        ...base,
        shape: "circle" as const,
        widthIn: d,
        heightIn: d,
      };
      const c = cheaperSize(
        config,
        quoteOrder(config, FX, digital),
        FX,
        digital,
      );
      if (c) expect(c.heightIn).toBe(c.widthIn);
    }
  });

  it("is never offered for a size that doesn't fit", () => {
    const config = { ...base, widthIn: 12, heightIn: 20 };
    const q = quoteOrder(config, FX, digital);
    expect(q.fits).toBe(false);
    expect(cheaperSize(config, q, FX, digital)).toBeNull();
  });
});

describe("cheaperSize from the design's size", () => {
  it("never offers a second cut past MAX_SHRINK of the design", () => {
    for (let w = 1; w <= 5; w += 0.25) {
      for (let h = 1; h <= 4; h += 0.25) {
        const design = { widthIn: w, heightIn: h };
        let config = { ...base, ...design };
        // Keep pressing "Usar" while a tip shows.
        for (let i = 0; i < 5; i++) {
          const c = cheaperSize(
            config,
            quoteOrder(config, FX, digital),
            FX,
            digital,
            design,
          );
          if (!c) break;
          config = { ...config, widthIn: c.widthIn, heightIn: c.heightIn };
        }
        expect(1 - config.widthIn / w).toBeLessThanOrEqual(MAX_SHRINK + 1e-9);
        expect(1 - config.heightIn / h).toBeLessThanOrEqual(MAX_SHRINK + 1e-9);
      }
    }
  });

  it("never cuts either side past MAX_SHRINK, even small ones", () => {
    for (let w = 0.5; w <= 1.5; w += 0.01) {
      const config = { ...base, widthIn: 3, heightIn: w };
      const c = cheaperSize(
        config,
        quoteOrder(config, FX, digital),
        FX,
        digital,
      );
      if (!c) continue;
      expect(1 - c.heightIn / w).toBeLessThanOrEqual(MAX_SHRINK + 1e-9);
      expect(1 - c.widthIn / 3).toBeLessThanOrEqual(MAX_SHRINK + 1e-9);
    }
  });
});

describe("labelsLostToMarks", () => {
  it("counts the labels the keep-out leaves out", () => {
    const config = { ...base, widthIn: 3.785, heightIn: 2.17 };
    const q = quoteOrder(config, FX, digital);
    const free = quoteOrder(config, FX, { ...digital, markClearanceMm: 0 });
    expect(labelsLostToMarks(config, q, digital)).toBe(
      free.perSheet - q.perSheet,
    );
    expect(labelsLostToMarks(config, q, digital)).toBeGreaterThan(0);
  });

  it("is 0 with no keep-out", () => {
    const off = { ...digital, markClearanceMm: 0 };
    const config = { ...base, widthIn: 3.785, heightIn: 2.17 };
    expect(labelsLostToMarks(config, quoteOrder(config, FX, off), off)).toBe(0);
  });
});
