import type {
  BackdropId,
  FinishId,
  LabelConfig,
  MaterialId,
  Quantity,
  ShapeId,
} from "./types";

export interface Choice<T extends string | number> {
  id: T;
  label: string;
  help: string;
}

export const MATERIALS: readonly Choice<MaterialId>[] = [
  {
    id: "coated-matte",
    label: "Couché satín mate",
    help: "Papel con acabado suave y sin brillo. Ideal para productos secos y empaques.",
  },
  {
    id: "coated-gloss",
    label: "Couché satín brillante",
    help: "Papel con brillo que hace resaltar los colores de tu diseño.",
  },
  {
    id: "bopp-white",
    label: "BOPP blanco",
    help: "Plástico blanco resistente al agua y aceite, ideal para productos refrigerados o de baño.",
  },
  {
    id: "bopp-clear",
    label: "BOPP transparente",
    help: "Plástico transparente: tu producto se ve a través de la etiqueta.",
  },
  {
    id: "bopp-metallic",
    label: "BOPP metalizado",
    help: "Plástico con acabado plateado metálico para un look premium.",
  },
];

export const FINISHES: readonly Choice<FinishId>[] = [
  {
    id: "unlaminated",
    label: "Sin laminar",
    help: "Acabado natural del material. La opción más económica.",
  },
  {
    id: "laminated",
    label: "Laminada",
    help: "Capa protectora contra rayones, humedad y roce.",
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
  {
    id: "file-contour",
    label: "Corte según mi archivo",
    help: "Tu archivo ya incluye la línea de corte (por ejemplo, una capa CutContour).",
  },
];

export const BACKDROPS: readonly {
  id: BackdropId;
  label: string;
  color: string;
}[] = [
  { id: "glass", label: "Vidrio", color: "#dfe9ec" },
  { id: "amber", label: "Ámbar", color: "#8a4b1f" },
  { id: "dark", label: "Oscuro", color: "#23272b" },
];

export const QUANTITY_STEPS: readonly Quantity[] = [
  100, 250, 500, 1000, 2500, 5000,
];

export const SIZE_LIMITS_IN = { min: 0.5, max: 12 } as const;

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

export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const MIN_PRINT_DPI = 150;

export const DEFAULT_CONFIG: LabelConfig = {
  material: "coated-matte",
  finish: "unlaminated",
  shape: "rounded",
  widthIn: 3,
  heightIn: 2,
  unit: "in",
  quantity: 500,
  backdrop: "amber",
};

export function findChoice<T extends string | number>(
  list: readonly Choice<T>[],
  id: T,
): Choice<T> {
  const choice = list.find((c) => c.id === id);
  if (!choice) throw new Error(`Unknown option id: ${String(id)}`);
  return choice;
}
