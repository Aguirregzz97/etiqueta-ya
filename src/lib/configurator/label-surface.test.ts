import { describe, expect, it } from "vitest";
import { labelSurface } from "./label-surface";

describe("labelSurface", () => {
  it("makes matte laminate visibly less shiny than gloss", () => {
    const gloss = labelSurface({ material: "satin-gloss", laminate: "gloss" });
    const matte = labelSurface({ material: "satin-gloss", laminate: "matte" });
    expect(matte.roughness).toBeGreaterThan(gloss.roughness);
    expect(matte.clearcoatRoughness).toBeGreaterThan(gloss.clearcoatRoughness);
  });

  it("adds a clearcoat only when laminated", () => {
    expect(
      labelSurface({ material: "bopp-white", laminate: "none" }).clearcoat,
    ).toBe(0);
    expect(
      labelSurface({ material: "bopp-white", laminate: "gloss" }).clearcoat,
    ).toBe(1);
    expect(
      labelSurface({ material: "bopp-white", laminate: "matte" }).clearcoat,
    ).toBe(1);
  });

  it("makes BOPP film smoother than satin paper", () => {
    expect(
      labelSurface({ material: "bopp-white", laminate: "none" }).roughness,
    ).toBeLessThan(
      labelSurface({ material: "satin-gloss", laminate: "none" }).roughness,
    );
  });

  it("is never metallic", () => {
    expect(
      labelSurface({ material: "bopp-white", laminate: "gloss" }).metalness,
    ).toBe(0);
  });
});
