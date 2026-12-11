// Reads an uploaded constancia in the browser (pdf.js, loaded on demand):
// its text, laid out, then what `parseConstancia` finds. The file never
// leaves the customer's device.
import {
  looksLikeConstancia,
  parseConstancia,
  type ConstanciaData,
} from "./constancia";
import { layoutText, type TextItem } from "./constancia-text";

export async function readConstancia(
  file: File,
): Promise<ConstanciaData | null> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });
  try {
    const doc = await task.promise;
    const pages: TextItem[][] = [];
    // The data is on the first pages; a constancia has 2 or 3.
    for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(
        content.items.filter((x) => "str" in x) as unknown as TextItem[],
      );
    }
    const text = layoutText(pages);
    return looksLikeConstancia(text) ? parseConstancia(text) : null;
  } finally {
    await task.destroy();
  }
}
