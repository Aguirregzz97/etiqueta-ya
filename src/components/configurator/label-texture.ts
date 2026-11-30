import { shapePath } from "@/lib/configurator/shape-path";
import type { LabelConfig, MaterialId } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";

const PX_PER_IN = 200;

const BASE_COLORS: Record<MaterialId, string | null> = {
  "coated-matte": "#fbfaf6",
  "coated-gloss": "#fbfaf6",
  "bopp-white": "#ffffff",
  "bopp-clear": null,
  "bopp-metallic": "#c9cdd1",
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
  config: LabelConfig,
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

  const base = BASE_COLORS[config.material];
  if (base) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
  }

  if (asset?.kind === "image") {
    const img = await loadHtmlImage(asset.src);
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    if (config.material === "bopp-metallic")
      ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.globalCompositeOperation = "source-over";
  } else if (!asset) {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "#ff7a45");
    gradient.addColorStop(1, "#ffc24b");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.min(w, h) * 0.2}px system-ui, sans-serif`;
    ctx.fillText("TU MARCA", w / 2, h / 2);
  } else {
    ctx.fillStyle = "#e7e5e0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#444";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.min(w, h) * 0.09}px system-ui, sans-serif`;
    ctx.fillText(asset.fileName, w / 2, h / 2, w * 0.9);
  }

  return canvas;
}
