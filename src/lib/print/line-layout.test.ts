import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { marksClear, printLayout } from "./line-layout";

const config = {
  material: "satin-gloss" as const,
  laminate: "none" as const,
  shape: "rounded" as const,
  widthIn: 3,
  heightIn: 2,
  marginIn: 0,
  labels: 500,
};

describe("printLayout", () => {
  it("lays the line out like the customer's preview and counts sheets", () => {
    const l = printLayout(config, DEFAULT_SETTINGS.digital);
    expect(l.perSheet).toBeGreaterThan(0);
    expect(l.placements).toHaveLength(l.perSheet);
    expect(l.sheets).toBe(
      Math.max(DEFAULT_SETTINGS.digital.minSheets, Math.ceil(500 / l.perSheet)),
    );
    // The printable area is centered on the page.
    expect(l.origin.ox * 2 + l.area.width).toBeCloseTo(l.page.width, 6);
    expect(l.origin.oy * 2 + l.area.height).toBeCloseTo(l.page.height, 6);
  });
  it("turns the page when the layout does", () => {
    const l = printLayout(
      { ...config, widthIn: 15, heightIn: 4 },
      DEFAULT_SETTINGS.digital,
    );
    expect(l.page).toEqual(
      l.orientation === "landscape"
        ? { width: 17, height: 11 }
        : { width: 11, height: 17 },
    );
  });
});

describe("marksClear", () => {
  it("is true with the default margins", () => {
    expect(marksClear(printLayout(config, DEFAULT_SETTINGS.digital))).toBe(
      true,
    );
  });
  it("counts the bleed that prints past the outer labels", () => {
    const l = printLayout(config, DEFAULT_SETTINGS.digital);
    const room = Math.min(l.origin.ox, l.origin.oy) - 12.5 / 25.4;
    expect(marksClear(l, room - 0.001)).toBe(true);
    expect(marksClear(l, room + 0.001)).toBe(false);
  });
  it("is false when the printable area reaches the marks", () => {
    const tight = {
      ...DEFAULT_SETTINGS.digital,
      sheetMarginXIn: 0.3,
      sheetMarginYIn: 0.3,
    };
    expect(marksClear(printLayout(config, tight))).toBe(false);
  });
});
