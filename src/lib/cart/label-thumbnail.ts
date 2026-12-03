import { renderLabelTexture } from "@/components/configurator/label-texture";
import type { LabelConfig } from "@/lib/configurator/types";
import { MAX_THUMBNAIL_CHARS } from "@/lib/cart/types";
import type { DesignAsset } from "@/lib/design-file/types";

function encode(
  source: HTMLCanvasElement,
  longSide: number,
  type: "image/webp" | "image/png",
  quality?: number,
): string | undefined {
  const scale = longSide / Math.max(source.width, source.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, quality);
}

/**
 * A small picture of the label as designed, for the cart line. Browser only.
 * Returns undefined when the design can't be drawn or the result is too big.
 */
export async function makeLabelThumbnail(
  config: Pick<
    LabelConfig,
    "material" | "shape" | "widthIn" | "heightIn" | "marginIn"
  >,
  asset: DesignAsset,
): Promise<string | undefined> {
  if (asset.kind !== "image") return undefined;
  try {
    const texture = await renderLabelTexture(config, asset);
    const fits = (url: string | undefined) =>
      url !== undefined && url.length <= MAX_THUMBNAIL_CHARS;
    const webp = encode(texture, 160, "image/webp", 0.8);
    if (!webp) return undefined;
    if (fits(webp)) return webp;
    // A browser without WebP encoding (Safari) returns PNG, which is bigger,
    // so shrink the picture instead of lowering the quality.
    if (webp.startsWith("data:image/png")) {
      for (const side of [96, 64]) {
        const png = encode(texture, side, "image/png");
        if (png && fits(png)) return png;
      }
      return undefined;
    }
    const lower = encode(texture, 160, "image/webp", 0.6);
    return lower && fits(lower) ? lower : undefined;
  } catch {
    return undefined;
  }
}
