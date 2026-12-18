// The original upload, for its owner (e.g. to edit it) or for staff once
// it's in an order. Always a download, sandboxed, never cached: SVGs can carry
// scripts and these are customers' private files.
import { get } from "@vercel/blob";
import { DESIGN_CONTENT_TYPES } from "@/lib/cart/design-files";
import { PDF_BOX_HEADER, asPdfBox } from "@/lib/design-file/pdf-box";
import type { DesignFormat } from "@/lib/design-file/types";
import { contentDisposition } from "@/lib/design-files/data-url";
import {
  designsBlobToken,
  findViewableDesignFile,
} from "@/lib/design-files/server";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  try {
    const row = await findViewableDesignFile(id);
    if (!row?.uploadedAt) return notFound();
    const token = designsBlobToken();
    if (!token) {
      console.error(
        "design-files: no Blob token configured for this environment (ETIQUETA_YA_DESIGNS_*_READ_WRITE_TOKEN)",
      );
      return notFound();
    }
    const blob = await get(row.pathname, {
      access: "private",
      token,
      useCache: false,
    });
    if (!blob || blob.statusCode !== 200) return notFound();
    return new Response(blob.stream, {
      headers: {
        "Content-Type":
          DESIGN_CONTENT_TYPES[row.format as DesignFormat] ??
          "application/octet-stream",
        "Content-Disposition": contentDisposition(row.fileName),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "private, no-store",
        // How the preview reads it, the same as its print files.
        [PDF_BOX_HEADER]: asPdfBox(row.pdfBox),
      },
    });
  } catch (error) {
    console.error("design-files: download failed:", error);
    return notFound();
  }
}
