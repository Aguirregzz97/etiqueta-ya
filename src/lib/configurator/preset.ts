// Options the digital configurator can open with, from its address
// (?material=bopp&acabado=mate&forma=ovalo): the "Etiquetas para …" use
// pages (src/lib/label-uses.ts) link to it with what suits that use. Words
// in Spanish, since customers see and share the address. Pure.
import type { LaminateId, MaterialId, ShapeId } from "./types";

export interface DigitalPreset {
  material?: MaterialId;
  laminate?: LaminateId;
  shape?: ShapeId;
}

const MATERIAL: Record<MaterialId, string> = {
  "satin-gloss": "satin",
  "bopp-white": "bopp",
};
const LAMINATE: Record<LaminateId, string> = {
  none: "sin",
  gloss: "brillante",
  matte: "mate",
};
const SHAPE: Record<ShapeId, string> = {
  rectangle: "rectangulo",
  rounded: "redondeada",
  circle: "circulo",
  oval: "ovalo",
};

function idOf<T extends string>(
  words: Record<T, string>,
  value: string | string[] | undefined,
): T | undefined {
  if (typeof value !== "string") return undefined;
  return (Object.keys(words) as T[]).find((id) => words[id] === value);
}

/** The preset in an address's query; unknown words are ignored. */
export function digitalPresetFrom(
  params: Record<string, string | string[] | undefined>,
): DigitalPreset {
  const preset: DigitalPreset = {};
  const material = idOf(MATERIAL, params.material);
  const laminate = idOf(LAMINATE, params.acabado);
  const shape = idOf(SHAPE, params.forma);
  if (material) preset.material = material;
  if (laminate) preset.laminate = laminate;
  if (shape) preset.shape = shape;
  return preset;
}

/** "material=bopp&acabado=mate&forma=ovalo" for a preset. */
export function digitalPresetQuery(preset: DigitalPreset): string {
  const query = new URLSearchParams();
  if (preset.material) query.set("material", MATERIAL[preset.material]);
  if (preset.laminate) query.set("acabado", LAMINATE[preset.laminate]);
  if (preset.shape) query.set("forma", SHAPE[preset.shape]);
  return query.toString();
}
