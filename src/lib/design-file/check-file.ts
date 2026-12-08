import { MAX_FILE_BYTES, MIN_PRINT_DPI } from "@/lib/configurator/options";
import { artBox } from "@/lib/configurator/margin";
import type { DesignAsset, DesignFormat } from "./types";

const FORMATS_BY_EXTENSION = new Map<string, DesignFormat>([
  ["pdf", "pdf"],
  ["ai", "ai"],
  ["png", "png"],
  ["jpg", "jpg"],
  ["jpeg", "jpg"],
  ["svg", "svg"],
  ["cdr", "cdr"],
]);

export const ACCEPT_ATTR = ".pdf,.png,.jpg,.jpeg,.svg,.ai,.cdr";

export type FileError = "unsupported" | "too-large";

export type FileCheck =
  { ok: true; format: DesignFormat } | { ok: false; error: FileError };

export function checkFile(name: string, sizeBytes: number): FileCheck {
  const dot = name.lastIndexOf(".");
  const format =
    dot === -1
      ? undefined
      : FORMATS_BY_EXTENSION.get(name.slice(dot + 1).toLowerCase());
  if (!format) return { ok: false, error: "unsupported" };
  if (sizeBytes > MAX_FILE_BYTES) return { ok: false, error: "too-large" };
  return { ok: true, format };
}

/**
 * How the artwork sits in the label: "cover" fills it (the digital
 * configurator, and laser "Que llene la etiqueta"), "contain" shows it whole
 * (laser "Que se vea completo").
 */
export type ArtFit = "cover" | "contain";

/** Inches an image of this shape is printed at inside the art box. */
function printedSizeIn(
  widthPx: number,
  heightPx: number,
  art: { w: number; h: number },
  fit: ArtFit,
): { w: number; h: number } {
  const ratio = widthPx / heightPx;
  // Fill both sides (the larger fit) or fit inside (the smaller).
  const w =
    fit === "cover"
      ? Math.max(art.w, art.h * ratio)
      : Math.min(art.w, art.h * ratio);
  return { w, h: w / ratio };
}

/** DPI of an image drawn into the art box with this fit. */
export function effectiveDpi(
  widthPx: number,
  heightPx: number,
  widthIn: number,
  heightIn: number,
  marginIn: number,
  fit: ArtFit = "cover",
): number {
  const art = artBox(widthIn, heightIn, marginIn);
  return widthPx / printedSizeIn(widthPx, heightPx, art, fit).w;
}

/**
 * The smallest version of this image, in pixels and in its own proportion,
 * that prints at MIN_PRINT_DPI: what the low-resolution warning asks for.
 */
export function minPixelsFor(
  asset: { widthPx: number; heightPx: number },
  widthIn: number,
  heightIn: number,
  marginIn: number,
  fit: ArtFit = "cover",
): { widthPx: number; heightPx: number } {
  const art = artBox(widthIn, heightIn, marginIn);
  const size = printedSizeIn(asset.widthPx, asset.heightPx, art, fit);
  return {
    widthPx: Math.ceil(size.w * MIN_PRINT_DPI - 1e-9),
    heightPx: Math.ceil(size.h * MIN_PRINT_DPI - 1e-9),
  };
}

export function isLowResolution(
  asset: DesignAsset | null,
  widthIn: number,
  heightIn: number,
  marginIn: number,
  fit: ArtFit = "cover",
): boolean {
  if (asset?.kind !== "image") return false;
  if (asset.format !== "png" && asset.format !== "jpg") return false;
  return (
    effectiveDpi(
      asset.widthPx,
      asset.heightPx,
      widthIn,
      heightIn,
      marginIn,
      fit,
    ) <
    MIN_PRINT_DPI - 1e-9
  );
}
