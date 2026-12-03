import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { getSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import {
  GUEST_COOKIE,
  canUseDesignFile,
  isGuestId,
  type Requester,
} from "./access";

export type DesignFileRow = typeof designFile.$inferSelect;

const ONE_YEAR_S = 60 * 60 * 24 * 365;

/**
 * Production deploys use the production store; everything else (Preview,
 * local dev) uses the staging store. Both tokens may be present on Vercel,
 * so pick by VERCEL_ENV rather than by which one exists.
 */
export function designsBlobToken(): string | undefined {
  return process.env.VERCEL_ENV === "production"
    ? process.env.ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN
    : process.env.ETIQUETA_YA_DESIGNS_STAGING_READ_WRITE_TOKEN;
}

/** The signed-in user and/or this browser's guest id. */
export async function getRequester(): Promise<Requester> {
  const session = await getSession();
  const guest = (await cookies()).get(GUEST_COOKIE)?.value;
  return {
    userId: session?.user.id ?? null,
    guestId: isGuestId(guest) ? guest : null,
  };
}

/** This browser's guest id, creating the cookie if needed (actions/routes only). */
export async function ensureGuestId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(GUEST_COOKIE)?.value;
  if (isGuestId(existing)) return existing;
  const id = crypto.randomUUID();
  jar.set(GUEST_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR_S,
  });
  return id;
}

const idSchema = z.uuid();

/** The row, when `who` may use it; null otherwise (including bad ids). */
export async function findUsableDesignFile(
  id: unknown,
  who: Requester,
): Promise<DesignFileRow | null> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  const [row] = await getDb()
    .select()
    .from(designFile)
    .where(eq(designFile.id, parsed.data))
    .limit(1);
  return row && canUseDesignFile(row, who) ? row : null;
}

/** The subset of `ids` that `who` may use and whose upload has finished. */
export async function usableDesignFileIds(
  ids: string[],
  who: Requester,
): Promise<Set<string>> {
  const valid = ids.filter((id) => idSchema.safeParse(id).success);
  if (valid.length === 0) return new Set();
  const rows = await getDb()
    .select({
      id: designFile.id,
      ownerUserId: designFile.ownerUserId,
      ownerGuestId: designFile.ownerGuestId,
    })
    .from(designFile)
    .where(
      and(inArray(designFile.id, valid), isNotNull(designFile.uploadedAt)),
    );
  return new Set(rows.filter((r) => canUseDesignFile(r, who)).map((r) => r.id));
}

/** After sign-in: this browser's guest uploads now belong to the user. */
export async function claimGuestDesignFiles(
  userId: string,
  guestId: string | null,
): Promise<void> {
  if (!guestId) return;
  await getDb()
    .update(designFile)
    .set({ ownerUserId: userId, ownerGuestId: null })
    .where(eq(designFile.ownerGuestId, guestId));
}
