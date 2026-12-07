import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { digitalForLine, printSpecOf } from "./print-spec";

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
