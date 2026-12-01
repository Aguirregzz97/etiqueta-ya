export type MaterialId = "satin-gloss" | "bopp-white";

export type LaminateId = "none" | "gloss" | "matte";

export type ShapeId = "rectangle" | "rounded" | "circle" | "oval";

export type Unit = "in" | "cm";

export interface LabelConfig {
  material: MaterialId;
  laminate: LaminateId;
  shape: ShapeId;
  widthIn: number;
  heightIn: number;
  /** Unprinted border inside the label; the artwork shrinks by this on every side. */
  marginIn: number;
  unit: Unit;
  /** Labels the customer asked for; the order rounds up to whole sheets. */
  labels: number;
}
