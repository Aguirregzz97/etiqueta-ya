import type { DesignAsset } from "./types";

const POINTS_PER_INCH = 72;
const MAX_RENDER_PX = 2400;

export async function loadPdf(
  file: File,
  format: "pdf" | "ai",
): Promise<DesignAsset> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    });
    const doc = await loadingTask.promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(
      4,
      MAX_RENDER_PX / Math.max(base.width, base.height),
    );
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    // Transparent background so clear BOPP can show the product behind the art.
    await page.render({ canvas, viewport, background: "rgba(0,0,0,0)" })
      .promise;

    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
        "image/png",
      ),
    );
    const asset: DesignAsset = {
      kind: "image",
      fileName: file.name,
      format,
      src: URL.createObjectURL(blob),
      widthPx: canvas.width,
      heightPx: canvas.height,
      physicalSizeIn: {
        width: base.width / POINTS_PER_INCH,
        height: base.height / POINTS_PER_INCH,
      },
      pageCount: doc.numPages,
    };
    await loadingTask.destroy();
    return asset;
  } catch {
    return {
      kind: "placeholder",
      fileName: file.name,
      format,
      reason: format === "ai" ? "ai-no-pdf" : "unreadable",
    };
  }
}
