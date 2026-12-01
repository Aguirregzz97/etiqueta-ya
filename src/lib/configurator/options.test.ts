import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  LAMINATES,
  MATERIALS,
  SHAPES,
  SIZE_LIMITS_IN,
  findChoice,
} from "./options";
import { layoutSheet } from "./sheet-layout";

describe("catalog", () => {
  it("offers the shop's two materials", () => {
    expect(MATERIALS.map((m) => m.id)).toEqual(["satin-gloss", "bopp-white"]);
  });

  it("offers no laminate, gloss and matte", () => {
    expect(LAMINATES.map((l) => l.id)).toEqual(["none", "gloss", "matte"]);
  });

  it("offers four cut shapes and no file contour", () => {
    expect(SHAPES.map((s) => s.id)).toEqual([
      "rectangle",
      "rounded",
      "circle",
      "oval",
    ]);
  });

  it("gives every choice Spanish help text", () => {
    for (const choice of [...MATERIALS, ...LAMINATES, ...SHAPES]) {
      expect(choice.help.length).toBeGreaterThan(10);
    }
  });

  it("finds a choice by id", () => {
    expect(findChoice(MATERIALS, "bopp-white").label).toBe("BOPP blanco");
  });

  it("throws for an unknown id", () => {
    expect(() => findChoice(MATERIALS, "nope" as never)).toThrow();
  });

  it("has a default config that fits the sheet", () => {
    expect(DEFAULT_CONFIG.widthIn).toBeGreaterThanOrEqual(SIZE_LIMITS_IN.min);
    expect(DEFAULT_CONFIG.heightIn).toBeGreaterThanOrEqual(SIZE_LIMITS_IN.min);
    expect(
      layoutSheet(DEFAULT_CONFIG.widthIn, DEFAULT_CONFIG.heightIn).perSheet,
    ).toBeGreaterThan(0);
    expect(DEFAULT_CONFIG.labels).toBeGreaterThan(0);
  });
});
