import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { LASER_FORMATS } from "./formats";
import {
  BLANK_PACK_SHEETS,
  LASER_LIST_USD_PER_1000,
  blankPackListUsd,
  minPrintedSheets,
  quoteLaserLabels,
  sheetListUsd,
} from "./pricing";

describe("laser list prices", () => {
  it("has the owner's three lists for every format", () => {
    expect(LASER_LIST_USD_PER_1000).toEqual({
      "1": { blank: 124.07, bw: 351, color: 567 },
      "2": { blank: 62.04, bw: 175.67, color: 283.63 },
      "30": { blank: 4.14, bw: 11.71, color: 18.91 },
      "50": { blank: 2.48, bw: 7.03, color: 11.35 },
      "80": { blank: 1.55, bw: 4.39, color: 7.09 },
    });
  });
  it("works out to about the same price per sheet for every format", () => {
    for (const f of LASER_FORMATS) {
      expect(sheetListUsd(f.id, "blank")).toBeCloseTo(0.124, 2);
      expect(sheetListUsd(f.id, "bw")).toBeCloseTo(0.351, 2);
      expect(sheetListUsd(f.id, "color")).toBeCloseTo(0.567, 2);
    }
  });
  it("sells blank sheets in packs of 250", () => {
    expect(BLANK_PACK_SHEETS).toBe(250);
    expect(blankPackListUsd("1")).toBeCloseTo(31.0175, 6);
  });
});

describe("printed minimum (provisional)", () => {
  it("is 1,000 labels, capped at 100 sheets", () => {
    expect(minPrintedSheets("80")).toBe(13);
    expect(minPrintedSheets("50")).toBe(20);
    expect(minPrintedSheets("30")).toBe(34);
    expect(minPrintedSheets("2")).toBe(100);
    expect(minPrintedSheets("1")).toBe(100);
  });
});

describe("quoteLaserLabels", () => {
  it("rounds up to whole sheets above the minimum", () => {
    const q = quoteLaserLabels(
      { formatId: "50", print: "bw", labels: 2010 },
      20,
      DEFAULT_SETTINGS.laser,
    );
    expect(q.sheets).toBe(41);
    expect(q.labelsDelivered).toBe(2050);
  });
  it("applies the minimum", () => {
    const q = quoteLaserLabels(
      { formatId: "80", print: "color", labels: 10 },
      20,
      DEFAULT_SETTINGS.laser,
    );
    expect(q.sheets).toBe(13);
    expect(q.minimumSheets).toBe(13);
    expect(q.labelsDelivered).toBe(1040);
  });
  it("prices like the digital labels: commission, buffer, IVA, rounded lines", () => {
    const q = quoteLaserLabels(
      { formatId: "80", print: "bw", labels: 1040 },
      20,
      DEFAULT_SETTINGS.laser,
    );
    const sheetUsd = (4.39 * 80) / 1000;
    const subtotal = Math.round((sheetUsd / 0.92) * 13 * 20 * 1.02 * 100) / 100;
    expect(q.subtotal).toBe(subtotal);
    expect(q.iva).toBe(Math.round(subtotal * 0.16 * 100) / 100);
    expect(q.total).toBe(Math.round((q.subtotal + q.iva) * 100) / 100);
    expect(q.unitPrice).toBeCloseTo(q.total / 1040, 10);
  });
  it("color costs more than black and white", () => {
    const bw = quoteLaserLabels(
      { formatId: "30", print: "bw", labels: 3000 },
      20,
      DEFAULT_SETTINGS.laser,
    );
    const color = quoteLaserLabels(
      { formatId: "30", print: "color", labels: 3000 },
      20,
      DEFAULT_SETTINGS.laser,
    );
    expect(color.total).toBeGreaterThan(bw.total);
    expect(bw.sheetPriceMxn).toBeGreaterThan(8);
  });
});

it("adds laser utilidad on top of the commission", () => {
  const input = { formatId: "50", print: "color", labels: 1000 } as const;
  const today = quoteLaserLabels(input, 20, DEFAULT_SETTINGS.laser);
  expect(quoteLaserLabels(input, 20, DEFAULT_SETTINGS.laser)).toEqual(today);
  const withProfit = quoteLaserLabels(input, 20, {
    utilidad: 0.1,
    comision: 0.08,
  });
  expect(withProfit.subtotal / today.subtotal).toBeCloseTo(0.92 / 0.82, 3);
});
