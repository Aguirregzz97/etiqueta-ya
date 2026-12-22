// Smaller copies of a design for previews that draw it many times at a few
// dozen pixels (the laser sheets and the digital planilla, through
// sharp-src.ts). Browsers shrink an <image> in SVG with a
// cheap filter that skips pixels, so fine text and barcodes turn to noise;
// a copy shrunk in halving steps keeps them. Browser only.

import { releaseBlankBorder } from "./blank-border";
import type { DesignAsset } from "./types";

/** The sizes we make, by the image's longest side in pixels. */
export const PREVIEW_LEVELS = [64, 128, 256, 512, 1024, 2048] as const;

/**
 * The smallest level that covers `neededPx` (the longest side the image is
 * drawn at, in device pixels); null (use the original, make nothing) when
 * even the largest is too small or the size isn't measured yet.
 */
export function previewLevel(neededPx: number): number | null {
  if (!Number.isFinite(neededPx) || neededPx <= 0) return null;
  return PREVIEW_LEVELS.find((level) => level >= neededPx) ?? null;
}

const cache = new Map<string, Map<number, Promise<string | null>>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

async function shrink(src: string, longSide: number): Promise<string | null> {
  const img = await loadImage(src);
  const scale = longSide / Math.max(img.naturalWidth, img.naturalHeight);
  // Already small enough: the original is as sharp as it gets.
  if (scale >= 1) return null;
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  let canvas: HTMLCanvasElement | null = null;
  const draw = (nextW: number, nextH: number): HTMLCanvasElement => {
    const next = document.createElement("canvas");
    next.width = nextW;
    next.height = nextH;
    const ctx = next.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas ?? img, 0, 0, nextW, nextH);
    w = nextW;
    h = nextH;
    return next;
  };
  // Halve while that stays above the target (each step averages neighbouring
  // pixels instead of skipping them), then one last step to the exact size.
  while (w / 2 >= targetW && h / 2 >= targetH) {
    canvas = draw(Math.floor(w / 2), Math.floor(h / 2));
  }
  if (!canvas || w !== targetW || h !== targetH) {
    canvas = draw(targetW, targetH);
  }
  const done = canvas;
  const blob = await new Promise<Blob | null>((resolve) =>
    done.toBlob(resolve, "image/png"),
  );
  return blob ? URL.createObjectURL(blob) : null;
}

/**
 * A copy of `src` whose longest side is `level` pixels (made once and kept),
 * or null when the original is already that small or the browser can't.
 */
export function downscaledUrl(
  src: string,
  level: number,
): Promise<string | null> {
  let sizes = cache.get(src);
  if (!sizes) {
    sizes = new Map();
    cache.set(src, sizes);
  }
  const known = sizes.get(level);
  if (known) return known;
  const made = shrink(src, level)
    .catch(() => null)
    .then((url) => {
      const current = cache.get(src);
      if (current?.get(level) !== made) {
        // Released (the design was replaced) while it was being made.
        if (url) URL.revokeObjectURL(url);
        return null;
      }
      if (!url) {
        // Nothing to keep: don't hold an entry for it.
        current.delete(level);
        if (current.size === 0) cache.delete(src);
      }
      return url;
    });
  sizes.set(level, made);
  return made;
}

/** Frees the copies made from `src` (when its preview is replaced). */
export function releaseDownscaled(src: string): void {
  const sizes = cache.get(src);
  if (!sizes) return;
  cache.delete(src);
  for (const made of sizes.values()) {
    void made.then((url) => {
      if (url) URL.revokeObjectURL(url);
    });
  }
}

/**
 * Frees a design preview: its shrunk copies, then its own object URL. Every
 * designer releases a replaced or abandoned preview through this.
 */
export function revokeDesignAsset(asset: DesignAsset | null): void {
  if (asset?.kind !== "image") return;
  releaseDownscaled(asset.src);
  releaseBlankBorder(asset.src);
  URL.revokeObjectURL(asset.src);
}
