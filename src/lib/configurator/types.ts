export type MaterialId =
  | "coated-matte"
  | "coated-gloss"
  | "bopp-white"
  | "bopp-clear"
  | "bopp-metallic";

export type FinishId = "laminated" | "unlaminated";

export type ShapeId =
  "rectangle" | "rounded" | "circle" | "oval" | "file-contour";

export type Unit = "in" | "cm";

export type BackdropId = "glass" | "amber" | "dark";

export type Quantity = 100 | 250 | 500 | 1000 | 2500 | 5000;

export interface LabelConfig {
  material: MaterialId;
  finish: FinishId;
  shape: ShapeId;
  widthIn: number;
  heightIn: number;
  unit: Unit;
  quantity: Quantity;
  backdrop: BackdropId;
}
