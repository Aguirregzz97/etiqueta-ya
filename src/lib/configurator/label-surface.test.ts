import { describe, expect, it } from "vitest";
import { labelSurface } from "./label-surface";

describe("labelSurface", () => {
  it("makes matte rougher than gloss", () => {
    const matte = labelSurface({
      material: "coated-matte",
      finish: "unlaminated",
    });
    const gloss = labelSurface({
      material: "coated-gloss",
      finish: "unlaminated",
    });
    expect(matte.roughness).toBeGreaterThan(gloss.roughness);
  });

  it("adds a clearcoat and smooths the surface when laminated", () => {
    const s = labelSurface({ material: "coated-matte", finish: "laminated" });
    expect(s.clearcoat).toBe(1);
    expect(s.roughness).toBeLessThanOrEqual(0.3);
  });

  it("makes metallic BOPP metallic", () => {
    const metallic = labelSurface({
      material: "bopp-metallic",
      finish: "unlaminated",
    });
    const white = labelSurface({
      material: "bopp-white",
      finish: "unlaminated",
    });
    // Partly metallic keeps diffuse light so the artwork stays bright.
    expect(metallic.metalness).toBeGreaterThanOrEqual(0.5);
    expect(metallic.metalness).toBeLessThanOrEqual(0.6);
    expect(metallic.metalness).toBeGreaterThan(white.metalness);
    expect(metallic.envMapIntensity).toBeGreaterThan(white.envMapIntensity);
  });

  it("makes clear BOPP transparent", () => {
    expect(
      labelSurface({ material: "bopp-clear", finish: "unlaminated" }),
    ).toMatchObject({
      transparent: true,
      alphaTest: 0,
    });
  });
});
