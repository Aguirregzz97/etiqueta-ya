import { PRINTABLE_IN } from "./sheet-layout";
import type { LabelConfig, LaminateId, MaterialId, ShapeId } from "./types";

export interface Choice<T extends string | number> {
  id: T;
  label: string;
  help: string;
}

export const MATERIALS: readonly Choice<MaterialId>[] = [
  {
    id: "satin-gloss",
    label: "Satín brillante",
    help: "Papel con brillo, de apariencia y tacto de papel. Ideal para productos secos y empaques.",
  },
  {
    id: "bopp-white",
    label: "BOPP blanco",
    help: "Película plástica blanca, más resistente: aguanta agua, aceite y rasgaduras.",
  },
];

export const LAMINATES: readonly Choice<LaminateId>[] = [
  {
    id: "none",
    label: "Sin laminar",
    help: "Acabado natural del material. La opción más económica.",
  },
  {
    id: "gloss",
    label: "Laminado brillante",
    help: "Capa protectora con brillo: colores más intensos y resistencia al roce.",
  },
  {
    id: "matte",
    label: "Laminado mate",
    help: "Capa protectora sin brillo: aspecto elegante y sin reflejos.",
  },
];

export const SHAPES: readonly Choice<ShapeId>[] = [
  {
    id: "rectangle",
    label: "Rectángulo",
    help: "Esquinas rectas, aprovecha todo el espacio.",
  },
  {
    id: "rounded",
    label: "Redondeada",
    help: "Rectángulo con esquinas suaves, la más popular.",
  },
  {
    id: "circle",
    label: "Círculo",
    help: "Mismo ancho y alto; ideal para tapas y sellos.",
  },
  {
    id: "oval",
    label: "Óvalo",
    help: "Forma elíptica, elegante para frascos y botellas.",
  },
];

export const LABEL_PRESETS: readonly number[] = [500, 1000, 2500, 5000];

/** Largest order the quantity input accepts; above this we quote by hand. */
export const MAX_LABELS = 1_000_000;

/** A label must fit the tabloid's printable area in some orientation. */
export const SIZE_LIMITS_IN = {
  min: 0.5,
  maxShort: PRINTABLE_IN.width,
  maxLong: PRINTABLE_IN.height,
} as const;

export const SIZE_PRESETS_IN: readonly { widthIn: number; heightIn: number }[] =
  [
    { widthIn: 1, heightIn: 1 },
    { widthIn: 2, heightIn: 2 },
    { widthIn: 3, heightIn: 2 },
    { widthIn: 3, heightIn: 3 },
    { widthIn: 4, heightIn: 2 },
    { widthIn: 4, heightIn: 6 },
  ];

export const ROUNDED_CORNER_RADIUS_IN = 0.125;

/** Unprinted border presets between the artwork and the label edge, inches. */
export const MARGIN_PRESETS_IN: readonly number[] = [0, 1 / 16, 1 / 8, 1 / 4];

/** A margin must leave at least this much artwork on the label's short side. */
export const MIN_ART_IN = 0.25;

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const MIN_PRINT_DPI = 150;

export const DEFAULT_CONFIG: LabelConfig = {
  material: "satin-gloss",
  laminate: "none",
  shape: "rounded",
  widthIn: 3,
  heightIn: 2,
  marginIn: 0,
  unit: "in",
  labels: 1000,
};

export function findChoice<T extends string | number>(
  list: readonly Choice<T>[],
  id: T,
): Choice<T> {
  const choice = list.find((c) => c.id === id);
  if (!choice) throw new Error(`Unknown option id: ${String(id)}`);
  return choice;
}
