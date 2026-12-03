// Issues short-lived client-upload tokens for design files (Vercel Blob,
// private store). Anyone may upload (guests too); the token only allows the
// configurator's formats, MAX_FILE_BYTES, and pathnames under designs/.
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import {
  DESIGN_CONTENT_TYPES,
  isDesignPathname,
} from "@/lib/cart/design-files";
import { MAX_FILE_BYTES } from "@/lib/configurator/options";
import { designsBlobToken } from "@/lib/design-files/server";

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
      onBeforeGenerateToken: async (pathname) => {
        if (!isDesignPathname(pathname)) {
          throw new RejectedPathError();
        }
        return {
          allowedContentTypes: Object.values(DESIGN_CONTENT_TYPES),
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: true,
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
