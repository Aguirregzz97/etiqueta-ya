// Issues short-lived client-upload tokens for design files (Vercel Blob,
// private store). Issues client-upload tokens only for a design_file row
// prepared by prepareDesignUpload for this requester (same pathname, not yet
// uploaded).
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { DESIGN_CONTENT_TYPES } from "@/lib/cart/design-files";
import { MAX_FILE_BYTES } from "@/lib/configurator/options";
import type { DesignFormat } from "@/lib/design-file/types";
import {
  designsBlobToken,
  findUsableDesignFile,
  getRequester,
} from "@/lib/design-files/server";

class RejectedPathError extends Error {}

export async function POST(request: Request): Promise<NextResponse> {
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const token = designsBlobToken();
  if (!token) {
    console.error(
      "designs upload: the Blob token for this environment is not set.",
    );
    return NextResponse.json({ error: "No se pudo subir." }, { status: 500 });
  }
  try {
    const result = await handleUpload({
      body,
      request,
      token,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const row = await findUsableDesignFile(
          clientPayload,
          await getRequester(),
        );
        // Only the exact file prepared for this browser/user, and only once.
        if (!row || row.pathname !== pathname || row.uploadedAt) {
          throw new RejectedPathError();
        }
        return {
          allowedContentTypes: [
            DESIGN_CONTENT_TYPES[row.format as DesignFormat],
          ],
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof RejectedPathError) {
      return NextResponse.json(
        { error: "Tipo de archivo no permitido." },
        { status: 400 },
      );
    }
    console.error("designs upload failed:", error);
    return NextResponse.json({ error: "No se pudo subir." }, { status: 500 });
  }
}
