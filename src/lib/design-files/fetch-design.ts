// Browser only: download a stored design file the requester may open and
// load it like a fresh upload (for editing and ordering again).
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import { PDF_BOX_HEADER, asPdfBox } from "@/lib/design-file/pdf-box";
import type { DesignAsset } from "@/lib/design-file/types";

export async function fetchDesignAsset(
  ref: { designFileId: string; fileName: string },
  signal?: AbortSignal,
): Promise<{ file: File; asset: DesignAsset }> {
  const response = await fetch(`/api/design-files/${ref.designFileId}`, {
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const file = new File([await response.blob()], ref.fileName, {
    type: response.headers.get("Content-Type") ?? "",
  });
  const check = checkFile(file.name, file.size);
  if (!check.ok) throw new Error(check.error);
  // Read it the way it was uploaded (pdf-box.ts), as its print files will.
  const pdfBox = asPdfBox(response.headers.get(PDF_BOX_HEADER));
  return { file, asset: await loadDesign(file, check.format, pdfBox) };
}
