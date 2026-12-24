"use server";

// Step 1 and 3 of an upload: create the owned row, then mark it uploaded.
// Step 2 (the bytes) goes from the browser straight to Blob through
// /api/designs/upload, which only allows the pathname of a row prepared here.
import { head } from "@vercel/blob";
import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import {
  DESIGN_CONTENT_TYPES,
  mediaTypeMatches,
} from "@/lib/cart/design-files";
import { MAX_THUMBNAIL_CHARS } from "@/lib/cart/types";
import { MAX_FILE_BYTES } from "@/lib/configurator/options";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import type { DesignFormat } from "@/lib/design-file/types";
import { designFilePathname } from "./access";
import { clientIp } from "./rate-limit";
import {
  designsBlobToken,
  ensureGuestId,
  findUsableDesignFile,
  getRequester,
  hashIp,
  prepareDesignRow,
} from "./server";

const formats = Object.keys(DESIGN_CONTENT_TYPES) as [
  DesignFormat,
  ...DesignFormat[],
];

const prepareSchema = z.object({
  fileName: z.string().min(1).max(255),
  format: z.enum(formats),
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  /** How the browser read it (absent: an older page, so the crop box). */
  pdfBox: z.enum(["trim", "crop"]).optional(),
});

export async function prepareDesignUpload(
  input: unknown,
): Promise<
  | { ok: true; id: string; pathname: string }
  | { ok: false; reason?: "too-many" }
> {
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  try {
    const who = await getRequester();
    const ownerGuestId = who.userId ? null : await ensureGuestId();
    const ip = clientIp(await headers());
    const ipHash = ip ? hashIp(ip) : null;
    const id = crypto.randomUUID();
    const pathname = designFilePathname(id, parsed.data.format);
    const prepared = await prepareDesignRow({
      id,
      ownerUserId: who.userId,
      ownerGuestId,
      pathname,
      fileName: parsed.data.fileName,
      format: parsed.data.format,
      sizeBytes: parsed.data.sizeBytes,
      pdfBox: parsed.data.pdfBox === "trim" ? "trim" : null,
      ipHash,
    });
    if (!prepared.ok) {
      console.warn("designs: upload limit reached", {
        signedIn: Boolean(who.userId),
        ownerFiles: prepared.recent.ownerFiles,
        ipFiles: prepared.recent.ip?.files ?? null,
      });
      return { ok: false, reason: "too-many" };
    }
    return { ok: true, id, pathname };
  } catch (error) {
    console.error("designs: could not prepare an upload:", error);
    return { ok: false };
  }
}

const finishSchema = z.object({
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  thumbnail: z
    .string()
    .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .max(MAX_THUMBNAIL_CHARS)
    .optional(),
});

export async function finishDesignUpload(
  id: unknown,
  meta: unknown,
): Promise<{ ok: boolean }> {
  const parsed = finishSchema.safeParse(meta);
  if (!parsed.success) return { ok: false };
  try {
    const row = await findUsableDesignFile(id, await getRequester());
    if (!row || row.uploadedAt) return { ok: false };
    const token = designsBlobToken();
    if (!token) {
      console.error(
        "designs: no Blob token configured for this environment (ETIQUETA_YA_DESIGNS_*_READ_WRITE_TOKEN)",
      );
      return { ok: false };
    }
    // The bytes must really be there, and match what was announced, before
    // the file can go in a cart.
    const blob = await head(row.pathname, { token });
    if (
      blob.size !== row.sizeBytes ||
      !mediaTypeMatches(
        blob.contentType,
        DESIGN_CONTENT_TYPES[row.format as DesignFormat],
      )
    ) {
      console.error("designs: uploaded blob does not match its row:", row.id);
      return { ok: false };
    }
    await getDb()
      .update(designFile)
      .set({
        uploadedAt: new Date(),
        widthPx: parsed.data.widthPx ?? null,
        heightPx: parsed.data.heightPx ?? null,
        thumbnail: parsed.data.thumbnail ?? null,
      })
      .where(and(eq(designFile.id, row.id), isNull(designFile.uploadedAt)));
    return { ok: true };
  } catch (error) {
    console.error("designs: could not finish an upload:", error);
    return { ok: false };
  }
}
