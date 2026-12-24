// Browser only: prepare an owned design_file, upload the bytes to the private
// store, then record that it finished (with a small artwork preview).
import { upload } from "@vercel/blob/client";
import { DESIGN_CONTENT_TYPES } from "@/lib/cart/design-files";
import type { DesignAsset } from "@/lib/design-file/types";
import { finishDesignUpload, prepareDesignUpload } from "./actions";
import { makeArtworkThumbnail } from "./thumbnail";

const MULTIPART_FROM_BYTES = 8 * 1024 * 1024;

/** Too many uploads in the last hour (`rate-limit.ts`). */
export class UploadLimitError extends Error {}

/** What the designers say when an upload fails. */
export function uploadErrorMessage(error: unknown): string {
  return error instanceof UploadLimitError
    ? "Subiste muchos diseños en poco tiempo. Espera unos minutos e intenta de nuevo."
    : "No pudimos subir tu diseño. Intenta de nuevo.";
}

/** Resolves to the new design_file id; throws when any step fails. */
export async function uploadDesignFile(
  file: File,
  asset: DesignAsset,
  onProgress?: (percentage: number) => void,
): Promise<string> {
  const prepared = await prepareDesignUpload({
    fileName: asset.fileName,
    format: asset.format,
    sizeBytes: file.size,
    pdfBox: asset.pdfBox ?? "crop",
  });
  if (!prepared.ok) {
    throw prepared.reason === "too-many"
      ? new UploadLimitError("Upload limit reached")
      : new Error("Could not prepare the upload");
  }
  const [, thumbnail] = await Promise.all([
    upload(prepared.pathname, file, {
      access: "private",
      handleUploadUrl: "/api/designs/upload",
      clientPayload: prepared.id,
      contentType: DESIGN_CONTENT_TYPES[asset.format],
      multipart: file.size >= MULTIPART_FROM_BYTES,
      onUploadProgress: ({ percentage }) => onProgress?.(percentage),
    }),
    makeArtworkThumbnail(asset),
  ]);
  const finished = await finishDesignUpload(prepared.id, {
    ...(asset.kind === "image"
      ? {
          widthPx: Math.max(1, Math.round(asset.widthPx)),
          heightPx: Math.max(1, Math.round(asset.heightPx)),
        }
      : {}),
    ...(thumbnail ? { thumbnail } : {}),
  });
  if (!finished.ok) throw new Error("Could not finish the upload");
  return prepared.id;
}
