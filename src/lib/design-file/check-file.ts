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

/** DPI of an image drawn with "slice" (cover) into the art box. */
export function effectiveDpi(
  widthPx: number,
  heightPx: number,
  widthIn: number,
  heightIn: number,
  marginIn: number,
): number {
  const art = artBox(widthIn, heightIn, marginIn);
  return Math.min(widthPx / art.w, heightPx / art.h);
}

export function isLowResolution(
  asset: DesignAsset | null,
  widthIn: number,
  heightIn: number,
  marginIn: number,
): boolean {
  if (asset?.kind !== "image") return false;
  if (asset.format !== "png" && asset.format !== "jpg") return false;
  return (
    effectiveDpi(asset.widthPx, asset.heightPx, widthIn, heightIn, marginIn) <
    MIN_PRINT_DPI
  );
}
