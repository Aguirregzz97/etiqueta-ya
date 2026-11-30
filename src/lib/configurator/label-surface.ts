import type { LabelConfig, MaterialId } from "./types";

const ROUGHNESS: Record<MaterialId, number> = {
  "coated-matte": 0.9,
  "coated-gloss": 0.35,
  "bopp-white": 0.4,
  "bopp-clear": 0.2,
  "bopp-metallic": 0.3,
};

export interface LabelSurface {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transparent: boolean;
  alphaTest: number;
}

export function labelSurface(
  config: Pick<LabelConfig, "material" | "finish">,
): LabelSurface {
  const laminated = config.finish === "laminated";
  const clear = config.material === "bopp-clear";
  const roughness = ROUGHNESS[config.material];
  return {
    roughness: laminated ? Math.min(roughness, 0.3) : roughness,
    metalness: config.material === "bopp-metallic" ? 0.55 : 0,
    envMapIntensity: config.material === "bopp-metallic" ? 1.8 : 1,
    clearcoat: laminated || config.material === "coated-gloss" ? 1 : 0,
    clearcoatRoughness: 0.1,
    transparent: clear,
    alphaTest: clear ? 0 : 0.5,
  };
}
