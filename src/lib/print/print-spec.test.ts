import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  digitalForLine,
  laserForLine,
  laserPrintSpecOf,
  printSpecOf,
} from "./print-spec";

describe("digitalForLine", () => {
  const current = { ...DEFAULT_SETTINGS.digital, minSheets: 50, labelGapMm: 3 };
  it("uses the planilla the line was priced with", () => {
    const spec = printSpecOf({ ...DEFAULT_SETTINGS.digital, minSheets: 40 });
    const { digital, frozen } = digitalForLine(current, spec);
    expect(frozen).toBe(true);
    expect(digital.minSheets).toBe(40);
    expect(digital.labelGapMm).toBe(DEFAULT_SETTINGS.digital.labelGapMm);
    // Print-only settings stay today's.
    expect(digital.bleedMm).toBe(current.bleedMm);
  });
  it("falls back to today's settings for older lines", () => {
    expect(digitalForLine(current, null)).toEqual({
      digital: current,
      frozen: false,
    });
    expect(digitalForLine(current, { junk: true }).frozen).toBe(false);
  });
});

describe("laser lines", () => {
  const laser = DEFAULT_SETTINGS.laser;
  it("freeze the format's layout and the minimum sheets", () => {
    expect(laserPrintSpecOf("30", laser)).toEqual({
      layout: laser.formats["30"],
      minSheets: laser.minSheets,
    });
  });
  it("print with the frozen layout over today's settings", () => {
    const frozen = laserPrintSpecOf("80", {
      ...laser,
      minSheets: 5,
      formats: {
        ...laser.formats,
        "80": { ...laser.formats["80"], marginLeftIn: 0.3 },
      },
    });
    const { laser: used, frozen: isFrozen } = laserForLine(laser, "80", frozen);
    expect(isFrozen).toBe(true);
    expect(used.minSheets).toBe(5);
    expect(used.formats["80"].marginLeftIn).toBe(0.3);
    // Other formats and prices stay today's.
    expect(used.formats["30"]).toEqual(laser.formats["30"]);
    expect(used.bw).toEqual(laser.bw);
  });
  it("fall back to today's settings for older lines", () => {
    expect(laserForLine(laser, "80", null)).toEqual({
      laser,
      frozen: false,
    });
    // A digital spec on a laser line isn't a laser spec.
    expect(
      laserForLine(laser, "80", printSpecOf(DEFAULT_SETTINGS.digital)).frozen,
    ).toBe(false);
  });
});
