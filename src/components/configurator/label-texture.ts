import { artBox, artPath } from "@/lib/configurator/margin";
import { shapePath } from "@/lib/configurator/shape-path";
import type { LabelConfig, MaterialId } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";

const PX_PER_IN = 200;

export const MATERIAL_COLORS: Record<MaterialId, string> = {
  "satin-gloss": "#fbfaf6",
  "bopp-white": "#ffffff",
};

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Texture image failed to load"));
    img.src = src;
  });
}

export async function renderLabelTexture(
  config: Pick<
    LabelConfig,
    "material" | "shape" | "widthIn" | "heightIn" | "marginIn"
  >,
  asset: DesignAsset | null,
): Promise<HTMLCanvasElement> {
  const { widthIn: w, heightIn: h } = config;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * PX_PER_IN);
  canvas.height = Math.round(h * PX_PER_IN);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  ctx.scale(PX_PER_IN, PX_PER_IN);
  ctx.clip(new Path2D(shapePath(config.shape, w, h)));
  ctx.fillStyle = MATERIAL_COLORS[config.material];
  ctx.fillRect(0, 0, w, h);

  // The artwork sits inside the margin; the border stays the material colour.
  const box = artBox(w, h, config.marginIn);
  ctx.save();
  ctx.clip(new Path2D(artPath(config.shape, w, h, config.marginIn)));
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;

  if (asset?.kind === "image") {
    const img = await loadHtmlImage(asset.src);
    // viewBox-only SVGs report naturalWidth 0; the loader's sizes carry a fallback.
    const scale = Math.max(box.w / asset.widthPx, box.h / asset.heightPx);
    const dw = asset.widthPx * scale;
    const dh = asset.heightPx * scale;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  } else if (!asset) {
    const gradient = ctx.createLinearGradient(
      box.x,
      box.y,
      box.x + box.w,
      box.y + box.h,
    );
    addBrandStops(gradient);
    ctx.fillStyle = gradient;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.min(box.w, box.h) * 0.2}px system-ui, sans-serif`;
    ctx.fillText("TU MARCA", cx, cy, box.w * 0.9);
  } else {
    ctx.fillStyle = "#e7e5e0";
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = "#444";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.min(box.w, box.h) * 0.09}px system-ui, sans-serif`;
    ctx.fillText(asset.fileName, cx, cy, box.w * 0.9);
  }
  ctx.restore();

  return canvas;
}

/** The sample label's gradient, in the site's current brand colours. */
function addBrandStops(gradient: CanvasGradient) {
  const css = getComputedStyle(document.documentElement);
  // Fallback hexes mirror the email palette in src/lib/orders/email-parts.ts.
  const stops: [number, string, string][] = [
    [0, css.getPropertyValue("--brand").trim(), "#2955d3"],
    [1, css.getPropertyValue("--brand-2").trim(), "#2ebbe8"],
  ];
  for (const [offset, color, fallback] of stops) {
    try {
      gradient.addColorStop(offset, color || fallback);
    } catch {
      // Older canvases can't parse oklch(); keep the brand blue.
      gradient.addColorStop(offset, fallback);
    }
  }
}
