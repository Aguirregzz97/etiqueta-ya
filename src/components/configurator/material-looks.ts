import type { MaterialId } from "@/lib/configurator/types";

export interface MaterialLook {
  base: "paper" | "white" | "clear" | "metal";
  saturation: number;
  grain: boolean;
  shine: boolean;
  artOpacity: number;
  blend: "normal" | "multiply";
}

export const MATERIAL_LOOKS: Record<MaterialId, MaterialLook> = {
  "coated-matte": {
    base: "paper",
    saturation: 0.85,
    grain: true,
    shine: false,
    artOpacity: 1,
    blend: "normal",
  },
  "coated-gloss": {
    base: "paper",
    saturation: 1.15,
    grain: false,
    shine: true,
    artOpacity: 1,
    blend: "normal",
  },
  "bopp-white": {
    base: "white",
    saturation: 1.05,
    grain: false,
    shine: false,
    artOpacity: 1,
    blend: "normal",
  },
  "bopp-clear": {
    base: "clear",
    saturation: 1,
    grain: false,
    shine: true,
    artOpacity: 0.92,
    blend: "normal",
  },
  "bopp-metallic": {
    base: "metal",
    saturation: 1,
    grain: false,
    shine: true,
    artOpacity: 1,
    blend: "multiply",
  },
};

export const BASE_FILLS: Record<
  Exclude<MaterialLook["base"], "metal">,
  string
> = {
  paper: "#fbfaf6",
  white: "#ffffff",
  clear: "rgba(255,255,255,0.08)",
};
