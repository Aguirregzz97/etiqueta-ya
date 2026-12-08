import type { DesignAsset } from "./types";

const POINTS_PER_INCH = 72;
const MAX_RENDER_PX = 2400;

export async function loadPdf(
  file: File,
  format: "pdf" | "ai",
): Promise<DesignAsset> {
  let loadingTask: { destroy(): Promise<void> } | undefined;
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();

    const task = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    });
    loadingTask = task;
    const doc = await task.promise;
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
    // Transparent background so clear BOPP can show the product behind the
    // art. pdf.js needs our own context for that: given a canvas, it opens one
    // with `alpha: false`, which starts opaque black, so a PDF that paints no
    // background (ReportLab, some exports) came out solid black. Passing only
    // `canvasContext` makes it draw here, on the main thread (its worker path
    // is the opaque one).
    const canvasContext = canvas.getContext("2d", { alpha: true });
    if (!canvasContext) throw new Error("no 2d context");
    await page.render({
      // null, not the canvas: pdf.js only uses canvasContext without one.
      canvas: null,
      canvasContext,
      viewport,
      background: "rgba(0,0,0,0)",
    }).promise;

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
    return asset;
  } catch {
    return {
      kind: "placeholder",
      fileName: file.name,
      format,
      reason: format === "ai" ? "ai-no-pdf" : "unreadable",
    };
  } finally {
    // Cleanup must never change the result or leak the blob URL.
    await loadingTask?.destroy().catch(() => {});
  }
}
