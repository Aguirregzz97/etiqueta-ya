// Browser only: uploads a design file straight to the private Blob store.
import { upload } from "@vercel/blob/client";
import type { DesignFormat } from "@/lib/design-file/types";
import { DESIGN_CONTENT_TYPES, designPathname } from "./design-files";

const MULTIPART_FROM_BYTES = 8 * 1024 * 1024;

/** Resolves to the stored pathname (designs/<name>-<random>.<ext>). */
export async function uploadDesign(
  file: File,
  format: DesignFormat,
  onProgress?: (percentage: number) => void,
): Promise<string> {
  const blob = await upload(designPathname(file.name), file, {
    access: "private",
    handleUploadUrl: "/api/designs/upload",
    contentType: DESIGN_CONTENT_TYPES[format],
    multipart: file.size >= MULTIPART_FROM_BYTES,
    onUploadProgress: ({ percentage }) => onProgress?.(percentage),
  });
  return blob.pathname;
}
