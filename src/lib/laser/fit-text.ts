import type { DesignShape, FitMode } from "./fit";

export const FIT_MODES_TEXT: Record<FitMode, string> = {
  contain: "Completo, con bordes",
  cover: "Llenar y recortar",
};

export const DESIGN_SHAPE_TEXT: Record<DesignShape, string> = {
  square: "cuadrado",
  wide: "horizontal",
  tall: "vertical",
};
