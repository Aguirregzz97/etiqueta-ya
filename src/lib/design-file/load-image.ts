import type { DesignAsset } from "./types";

export async function loadImage(
  file: File,
  format: "png" | "jpg" | "svg",
): Promise<DesignAsset> {
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image failed to load"));
      el.src = src;
    });
    // SVGs without width/height report 0; fall back to a square so layout still works.
    const sizeUnknown = !img.naturalWidth || !img.naturalHeight;
    return {
      kind: "image",
      fileName: file.name,
      format,
      src,
      widthPx: img.naturalWidth || 1000,
      heightPx: img.naturalHeight || 1000,
      ...(sizeUnknown ? { sizeUnknown: true as const } : {}),
    };
  } catch {
    URL.revokeObjectURL(src);
    return {
      kind: "placeholder",
      fileName: file.name,
      format,
      reason: "unreadable",
    };
  }
}
