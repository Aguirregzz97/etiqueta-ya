import type { LabelConfig, MaterialId } from "./types";

const ROUGHNESS: Record<MaterialId, number> = {
  "satin-gloss": 0.45,
  "bopp-white": 0.35,
};

export interface LabelSurface {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  clearcoat: number;
  clearcoatRoughness: number;
  alphaTest: number;
}

export function labelSurface(
  config: Pick<LabelConfig, "material" | "laminate">,
): LabelSurface {
  const base = ROUGHNESS[config.material];
  const finish = {
    none: { roughness: base, clearcoat: 0, clearcoatRoughness: 0 },
    gloss: {
      roughness: Math.min(base, 0.25),
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    },
    matte: { roughness: 0.85, clearcoat: 1, clearcoatRoughness: 0.75 },
  }[config.laminate];
  return { ...finish, metalness: 0, envMapIntensity: 1, alphaTest: 0.5 };
}
