import { designRect, type PdfBox, type PdfRect } from "./pdf-box";
import type { DesignAsset } from "./types";

const POINTS_PER_INCH = 72;
const MAX_RENDER_PX = 2400;
/**
 * Larger files skip the TrimBox: pdf-lib parses the whole file on the main
 * thread to find it. They're read (and stored) as their crop box, like
 * uploads from before the rule.
 */
const TRIM_MAX_BYTES = 15 * 1024 * 1024;

/**
 * Page 1's TrimBox, read with pdf-lib (pdf.js doesn't expose it): null when
 * it has none or it's malformed, undefined when pdf-lib can't parse the file
 * (then the print files couldn't either: read it as its crop box).
 */
async function readTrimBox(
  bytes: Uint8Array,
): Promise<PdfRect | null | undefined> {
  let page;
  try {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    page = doc.getPage(0);
  } catch {
    return undefined;
  }
  try {
    const { PDFName } = await import("pdf-lib");
    // getTrimBox() falls back to the crop box: only a real TrimBox counts.
    if (!page.node.get(PDFName.of("TrimBox"))) return null;
    return page.getTrimBox();
  } catch {
    return null;
  }
}

/** Where a PDF rectangle lands on the viewport's canvas (turned, y down). */
function canvasRect(
  viewport: { convertToViewportPoint(x: number, y: number): number[] },
  box: PdfRect,
) {
  const [x1, y1] = viewport.convertToViewportPoint(box.x, box.y);
  const [x2, y2] = viewport.convertToViewportPoint(
    box.x + box.width,
    box.y + box.height,
  );
  return {
    left: Math.min(x1, x2),
    top: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export async function loadPdf(
  file: File,
  format: "pdf" | "ai",
  pdfBox: PdfBox,
): Promise<DesignAsset> {
  let loadingTask: { destroy(): Promise<void> } | undefined;
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();

    const bytes = new Uint8Array(await file.arrayBuffer());
    // pdf.js may take over the buffer it's given: pdf-lib reads a copy.
    const trimBox =
      pdfBox === "trim" && file.size <= TRIM_MAX_BYTES
        ? readTrimBox(bytes.slice())
        : Promise.resolve(undefined);
    const task = pdfjs.getDocument({ data: bytes });
    loadingTask = task;
    const doc = await task.promise;
    const page = await doc.getPage(1);
    // page.view is the crop box (within the media box), [x1, y1, x2, y2].
    const [vx1, vy1, vx2, vy2] = page.view;
    const crop = { x: vx1, y: vy1, width: vx2 - vx1, height: vy2 - vy1 };
    const trim = await trimBox;
    // What we actually read it with, stored with the upload so the print
    // files do the same: "trim" only when the TrimBox could be looked for.
    const used: PdfBox = trim === undefined ? "crop" : "trim";
    const box = designRect(crop, trim, used);

    // The design's size as shown (turned by /Rotate), in points.
    const base = canvasRect(page.getViewport({ scale: 1 }), box);
    const scale = Math.min(
      4,
      MAX_RENDER_PX / Math.max(base.width, base.height),
    );
    const viewport = page.getViewport({ scale });
    const area = canvasRect(viewport, box);

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(area.width));
    canvas.height = Math.max(1, Math.round(area.height));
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
      // Only the design's box lands on the canvas.
      transform: [1, 0, 0, 1, -area.left, -area.top],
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
      ...(used === "trim" ? { pdfBox: used } : {}),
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
