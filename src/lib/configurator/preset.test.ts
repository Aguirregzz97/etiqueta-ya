import { describe, expect, it } from "vitest";
import { digitalPresetFrom, digitalPresetQuery } from "./preset";
import { configuratorReducer, initialState, stateWithPreset } from "./state";

describe("digital presets in the address", () => {
  it("reads the Spanish words and writes them back", () => {
    const preset = digitalPresetFrom({
      material: "bopp",
      acabado: "mate",
      forma: "ovalo",
    });
    expect(preset).toEqual({
      material: "bopp-white",
      laminate: "matte",
      shape: "oval",
    });
    expect(digitalPresetQuery(preset)).toBe(
      "material=bopp&acabado=mate&forma=ovalo",
    );
  });

  it("ignores unknown or repeated values", () => {
    expect(
      digitalPresetFrom({ material: "vinil", acabado: ["mate", "sin"] }),
    ).toEqual({});
  });
});

describe("stateWithPreset", () => {
  it("opens with the preset's options, sized by the shape's rules", () => {
    const state = stateWithPreset({
      material: "bopp-white",
      laminate: "gloss",
      shape: "circle",
    });
    expect(state.config).toMatchObject({
      material: "bopp-white",
      laminate: "gloss",
      shape: "circle",
    });
    // A circle is as wide as it is tall.
    expect(state.config.widthIn).toBe(state.config.heightIn);
  });

  it("a later preset keeps the design in progress", () => {
    const start = { ...stateWithPreset(undefined), showGuides: false };
    const next = configuratorReducer(start, {
      type: "applyPreset",
      preset: { material: "bopp-white", shape: "oval" },
    });
    expect(next.config).toMatchObject({
      material: "bopp-white",
      shape: "oval",
    });
    expect(next.showGuides).toBe(false);
  });

  it("without a preset, the usual start", () => {
    expect(stateWithPreset(undefined)).toBe(initialState);
    expect(stateWithPreset({})).toEqual(initialState);
  });
});
