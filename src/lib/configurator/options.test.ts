import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  FINISHES,
  MATERIALS,
  QUANTITY_STEPS,
  SHAPES,
  SIZE_LIMITS_IN,
  findChoice,
} from "./options";

describe("catalog", () => {
  it("has the five materials from the spec, in order", () => {
    expect(MATERIALS.map((m) => m.id)).toEqual([
      "coated-matte",
      "coated-gloss",
      "bopp-white",
      "bopp-clear",
      "bopp-metallic",
    ]);
  });

  it("gives every material, finish and shape Spanish help text", () => {
    for (const choice of [...MATERIALS, ...FINISHES, ...SHAPES]) {
      expect(choice.help.length).toBeGreaterThan(10);
    }
  });

  it("finds a choice by id", () => {
    expect(findChoice(MATERIALS, "bopp-clear").label).toBe("BOPP transparente");
  });

  it("throws for an unknown id", () => {
    expect(() => findChoice(MATERIALS, "nope" as never)).toThrow();
  });

  it("has a default config inside the limits", () => {
    expect(DEFAULT_CONFIG.widthIn).toBeGreaterThanOrEqual(SIZE_LIMITS_IN.min);
    expect(DEFAULT_CONFIG.widthIn).toBeLessThanOrEqual(SIZE_LIMITS_IN.max);
    expect(QUANTITY_STEPS).toContain(DEFAULT_CONFIG.quantity);
  });
});
