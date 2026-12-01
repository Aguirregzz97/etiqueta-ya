import { loadImage } from "./load-image";
import { loadPdf } from "./load-pdf";
import type { DesignAsset, DesignFormat } from "./types";

export async function loadDesign(
  file: File,
  format: DesignFormat,
): Promise<DesignAsset> {
  switch (format) {
    case "png":
    case "jpg":
    case "svg":
      return loadImage(file, format);
    case "pdf":
    case "ai":
      return loadPdf(file, format);
    case "cdr":
      return {
        kind: "placeholder",
        fileName: file.name,
        format,
        reason: "cdr",
      };
  }
}
