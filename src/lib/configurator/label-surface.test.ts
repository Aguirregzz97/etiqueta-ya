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
    expect(
      labelSurface({ material: "bopp-metallic", finish: "unlaminated" })
        .metalness,
    ).toBe(0.85);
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
