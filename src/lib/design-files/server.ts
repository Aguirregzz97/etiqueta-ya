import "server-only";
import { createHmac } from "node:crypto";
import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { getStaff } from "@/lib/admin/staff";
import { getSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import { isDesignFileOrdered } from "@/lib/orders/server";
import {
  GUEST_COOKIE,
  canUseDesignFile,
  isGuestId,
  type Requester,
} from "./access";
import { UPLOAD_LIMITS, uploadLimited, type RecentUploads } from "./rate-limit";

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

/** A keyed hash of an IP address: the address itself is never stored. */
export function hashIp(ip: string): string | null {
  // Without the key the hash could be reversed by trying every address:
  // then no address is kept at all (only the owner limit applies).
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(`design-upload:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

type DesignFileInsert = typeof designFile.$inferInsert & {
  id: string;
  sizeBytes: number;
};

/**
 * Creates a prepared upload's row unless it goes over the hourly limits
 * (`rate-limit.ts`). One batch, a single transaction: it takes a lock for
 * the address (or, without one, the owner), inserts, then counts the window
 * including the new row, so requests sent at the same moment queue up and
 * each sees the ones before it. Over a limit, the row is deleted again.
 */
export async function prepareDesignRow(
  values: DesignFileInsert,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; recent: RecentUploads }> {
  const db = getDb();
  const since = new Date(now.getTime() - UPLOAD_LIMITS.windowMs);
  const ipHash = values.ipHash ?? null;
  const ownerMatch = values.ownerUserId
    ? eq(designFile.ownerUserId, values.ownerUserId)
    : values.ownerGuestId
      ? eq(designFile.ownerGuestId, values.ownerGuestId)
      : sql`false`;
  const lockKey = ipHash
    ? `design-upload:ip:${ipHash}`
    : `design-upload:owner:${values.ownerUserId ?? values.ownerGuestId}`;
  const [, , mine, fromIp] = await db.batch([
    db.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`),
    db.insert(designFile).values(values),
    db
      .select({ files: sql<number>`count(*)::int` })
      .from(designFile)
      .where(and(ownerMatch, gt(designFile.createdAt, since))),
    db
      .select({
        files: sql<number>`count(*)::int`,
        bytes: sql<string>`coalesce(sum(${designFile.sizeBytes}), 0)`,
      })
      .from(designFile)
      .where(
        and(
          ipHash ? eq(designFile.ipHash, ipHash) : sql`false`,
          gt(designFile.createdAt, since),
        ),
      ),
  ]);
  // What came before this one (the counts include the new row).
  const recent: RecentUploads = {
    ownerFiles: Math.max(0, (mine[0]?.files ?? 1) - 1),
    ip: ipHash
      ? {
          files: Math.max(0, (fromIp[0]?.files ?? 1) - 1),
          bytes: Math.max(0, Number(fromIp[0]?.bytes ?? 0) - values.sizeBytes),
        }
      : null,
  };
  if (!uploadLimited(recent, values.sizeBytes)) return { ok: true };
  await db.delete(designFile).where(eq(designFile.id, values.id));
  return { ok: false, recent };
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

/**
 * Marks the owner's design as used (the cart's thumbnail, editing a line),
 * at most once a day, so the cleanup keeps designs still in a guest's cart.
 * Best effort: a failure never blocks the file.
 */
async function touchDesignFile(id: string): Promise<void> {
  try {
    await getDb()
      .update(designFile)
      .set({ lastUsedAt: sql`now()` })
      .where(
        and(
          eq(designFile.id, id),
          or(
            isNull(designFile.lastUsedAt),
            lt(designFile.lastUsedAt, sql`now() - interval '1 day'`),
          ),
        ),
      );
  } catch (error) {
    console.error("design-files: could not mark a design used:", error);
  }
}

/**
 * For the file routes: the owner's own file, or, for staff, any file a paid
 * (or payment-in-progress) order uses. Null (404) otherwise.
 */
export async function findViewableDesignFile(
  id: unknown,
): Promise<DesignFileRow | null> {
  const row = await findUsableDesignFile(id, await getRequester());
  if (row) {
    await touchDesignFile(row.id);
    return row;
  }
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  // The database's role, not the session cookie's (see getStaff).
  if (!(await getStaff())) return null;
  const [file] = await getDb()
    .select()
    .from(designFile)
    .where(eq(designFile.id, parsed.data))
    .limit(1);
  return file && (await isDesignFileOrdered(file.id)) ? file : null;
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

/** Forgets this browser's guest id (actions/routes only); the next upload makes a new one. */
export async function clearGuestId(): Promise<void> {
  (await cookies()).delete(GUEST_COOKIE);
}

/**
 * On the sign-in merge: the guest uploads `ids` (the designs of the guest
 * cart being merged) now belong to the user. Anything else this browser
 * uploaded as a guest stays untouched.
 */
export async function claimGuestDesignFiles(
  userId: string,
  guestId: string | null,
  ids: string[],
): Promise<void> {
  const valid = ids.filter((id) => idSchema.safeParse(id).success);
  if (!guestId || valid.length === 0) return;
  await getDb()
    .update(designFile)
    .set({ ownerUserId: userId, ownerGuestId: null })
    .where(
      and(eq(designFile.ownerGuestId, guestId), inArray(designFile.id, valid)),
    );
}
