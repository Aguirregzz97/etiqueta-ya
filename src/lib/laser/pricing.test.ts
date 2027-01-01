import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type LaserSettings } from "@/lib/settings/schema";
import { LASER_FORMATS } from "./formats";
import { laserSheetPresets, quoteLaserLabels } from "./pricing";

const laser = DEFAULT_SETTINGS.laser;

describe("quoteLaserLabels", () => {
  it("rounds up to whole sheets above the minimum", () => {
    const q = quoteLaserLabels(
      { formatId: "50", print: "bw", labels: 2010 },
      20,
      laser,
    );
    expect(q.sheets).toBe(41);
    expect(q.labelsDelivered).toBe(2050);
  });

  it("applies the minimum from the settings", () => {
    const q = quoteLaserLabels(
      { formatId: "80", print: "color", labels: 10 },
      20,
      laser,
    );
    expect(q.minimumSheets).toBe(10);
    expect(q.sheets).toBe(10);
    expect(q.labelsDelivered).toBe(800);
    const higher = quoteLaserLabels(
      { formatId: "80", print: "color", labels: 10 },
      20,
      { ...laser, minSheets: 25 },
    );
    expect(higher.sheets).toBe(25);
  });

  it("charges sheets with commission and buffer, plus the job, then IVA", () => {
    const q = quoteLaserLabels(
      { formatId: "30", print: "bw", labels: 600 },
      20,
      laser,
    );
    // 0.39 ÷ 0.92 (comisión), rounded to 4 decimals.
    const sheets = Math.round(0.4239 * 20 * 20 * 1.02 * 100) / 100;
    const subtotal = Math.round((sheets + 150) * 100) / 100;
    expect(q.sheets).toBe(20);
    expect(q.fixedMxn).toBe(150);
    expect(q.subtotal).toBeCloseTo(subtotal, 2);
    expect(q.iva).toBe(Math.round(q.subtotal * 0.16 * 100) / 100);
    expect(q.total).toBe(Math.round((q.subtotal + q.iva) * 100) / 100);
    expect(q.unitPrice).toBeCloseTo(q.total / 600, 10);
  });

  it("costs the same per sheet in every format", () => {
    const totals = LASER_FORMATS.map(
      (f) =>
        quoteLaserLabels(
          { formatId: f.id, print: "bw", labels: f.perSheet * 30 },
          20,
          laser,
        ).total,
    );
    expect(new Set(totals).size).toBe(1);
  });

  it("uses each print's own sheet cost and job charge", () => {
    const input = { formatId: "30", print: "color", labels: 3000 } as const;
    const color = quoteLaserLabels(input, 20, laser);
    const bw = quoteLaserLabels({ ...input, print: "bw" }, 20, laser);
    expect(color.total).toBeGreaterThan(bw.total);
    const cheaperJob: LaserSettings = {
      ...laser,
      color: { ...laser.color, fixedMxn: 0 },
    };
    const noJob = quoteLaserLabels(input, 20, cheaperJob);
    expect(color.subtotal - noJob.subtotal).toBeCloseTo(150, 2);
    expect(quoteLaserLabels({ ...input, print: "bw" }, 20, cheaperJob)).toEqual(
      bw,
    );
  });

  it("puts utilidad and comisión on the sheets only, not the job", () => {
    const input = { formatId: "50", print: "color", labels: 1000 } as const;
    const noJob = { ...laser, color: { ...laser.color, fixedMxn: 0 } };
    const today = quoteLaserLabels(input, 20, noJob);
    const withProfit = quoteLaserLabels(input, 20, { ...noJob, utilidad: 0.1 });
    expect(withProfit.subtotal / today.subtotal).toBeCloseTo(0.92 / 0.82, 3);
    const jobOnly = quoteLaserLabels(input, 20, {
      ...laser,
      utilidad: 0.1,
    });
    expect(jobOnly.subtotal - withProfit.subtotal).toBeCloseTo(150, 2);
  });
});

describe("laserSheetPresets", () => {
  it("starts at the minimum and offers up to four amounts", () => {
    expect(laserSheetPresets(10)).toEqual([10, 25, 50, 100]);
    expect(laserSheetPresets(25)).toEqual([25, 50, 100, 250]);
    expect(laserSheetPresets(60)).toEqual([60, 100, 250]);
    expect(laserSheetPresets(300)).toEqual([300]);
  });
});

describe("job charge waiver", () => {
  const input = { formatId: "30", print: "color", labels: 300 } as const;
  // The labels' amount before IVA and without the charge.
  const products = (s: LaserSettings) => {
    const q = quoteLaserLabels(input, 20, { ...s, waiveFixedFromMxn: 0 });
    return Math.round((q.subtotal - q.fixedMxn) * 100) / 100;
  };

  it("keeps the charge below the threshold", () => {
    const amount = products(laser);
    const q = quoteLaserLabels(input, 20, {
      ...laser,
      waiveFixedFromMxn: amount + 0.01,
    });
    expect(q.fixedMxn).toBe(laser.color.fixedMxn);
    expect(q.fixedWaived).toBe(false);
    expect(q.waiveFromMxn).toBe(amount + 0.01);
  });

  it("drops it when the labels reach the threshold", () => {
    const amount = products(laser);
    const q = quoteLaserLabels(input, 20, {
      ...laser,
      waiveFixedFromMxn: amount,
    });
    expect(q.fixedMxn).toBe(0);
    expect(q.fixedWaived).toBe(true);
    expect(q.subtotal).toBe(amount);
  });

  it("never drops it when the threshold is 0", () => {
    const q = quoteLaserLabels(input, 20, { ...laser, waiveFixedFromMxn: 0 });
    expect(q.fixedMxn).toBe(laser.color.fixedMxn);
    expect(q.fixedWaived).toBe(false);
    expect(q.waiveFromMxn).toBeNull();
  });
});
