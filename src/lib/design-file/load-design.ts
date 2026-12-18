import { loadImage } from "./load-image";
import { loadPdf } from "./load-pdf";
import type { PdfBox } from "./pdf-box";
import type { DesignAsset, DesignFormat } from "./types";

/**
 * `pdfBox` says how a PDF/AI is read: "trim" for a new upload, or what the
 * stored file was uploaded with (pdf-box.ts). Other formats ignore it.
 */
export async function loadDesign(
  file: File,
  format: DesignFormat,
  pdfBox: PdfBox,
): Promise<DesignAsset> {
  switch (format) {
    case "png":
    case "jpg":
    case "svg":
      return loadImage(file, format);
    case "pdf":
    case "ai":
      return loadPdf(file, format, pdfBox);
    case "cdr":
      return {
        kind: "placeholder",
        fileName: file.name,
        format,
        reason: "cdr",
      };
  }
}
