import type { MaterialId } from "@/lib/configurator/types";

export interface MaterialLook {
  base: "paper" | "white";
  saturation: number;
  grain: boolean;
  shine: boolean;
}

export const MATERIAL_LOOKS: Record<MaterialId, MaterialLook> = {
  "satin-gloss": { base: "paper", saturation: 1.1, grain: true, shine: true },
  "bopp-white": { base: "white", saturation: 1.05, grain: false, shine: false },
};

export const BASE_FILLS: Record<MaterialLook["base"], string> = {
  paper: "#fbfaf6",
  white: "#ffffff",
};
