// Browser only: a small preview of the artwork itself (not the label). The
// cart draws the label's shape, material and margin around it.
import { MAX_THUMBNAIL_CHARS } from "@/lib/cart/types";
import type { DesignAsset } from "@/lib/design-file/types";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Artwork image failed to load"));
    img.src = src;
  });
}

function encode(
  img: HTMLImageElement,
  widthPx: number,
  heightPx: number,
  longSide: number,
  type: "image/webp" | "image/png",
  quality?: number,
): string | undefined {
  const scale = Math.min(1, longSide / Math.max(widthPx, heightPx));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(widthPx * scale));
  canvas.height = Math.max(1, Math.round(heightPx * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, quality);
}

/** Undefined when the artwork can't be drawn or no encoding fits the cap. */
export async function makeArtworkThumbnail(
  asset: DesignAsset,
): Promise<string | undefined> {
  if (asset.kind !== "image") return undefined;
  try {
    const img = await loadImage(asset.src);
    const fits = (url: string | undefined): url is string =>
      url !== undefined && url.length <= MAX_THUMBNAIL_CHARS;
    const at = (side: number, type: "image/webp" | "image/png", q?: number) =>
      encode(img, asset.widthPx, asset.heightPx, side, type, q);
    const first = at(256, "image/webp", 0.8);
    if (!first) return undefined;
    if (first.startsWith("data:image/webp")) {
      for (const candidate of [
        first,
        at(256, "image/webp", 0.6),
        at(160, "image/webp", 0.6),
      ]) {
        if (fits(candidate)) return candidate;
      }
      return undefined;
    }
    // No WebP encoding (Safari returns PNG): shrink instead.
    for (const side of [128, 96, 64]) {
      const png = at(side, "image/png");
      if (fits(png)) return png;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
