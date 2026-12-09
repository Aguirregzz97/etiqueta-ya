// What the daily design cleanup deletes (pure; the queries are in
// cleanup.ts). A guest's cart lives in their browser, so for guest uploads
// age is the only signal that nobody still needs them.

/** Finished uploads on no order and in no signed-in cart go after this. */
export const UNUSED_DESIGN_DAYS = 30;
/** Uploads that never finished (no `uploaded_at`) go after this. */
export const UNFINISHED_UPLOAD_HOURS = 24;
/** Stored files with no design_file row (a failed delete) go after this. */
export const ORPHAN_BLOB_HOURS = 24;
/** At most this many designs per run; the rest wait for the next day. */
export const CLEANUP_BATCH = 500;

const HOUR = 60 * 60 * 1000;

export interface CleanupCutoffs {
  /** Finished uploads before this are unused designs. */
  unused: Date;
  /** Unfinished uploads created before this are abandoned. */
  unfinished: Date;
  /** Row-less stored files uploaded before this are orphans. */
  orphan: Date;
}

export function cleanupCutoffs(now: Date): CleanupCutoffs {
  const t = now.getTime();
  return {
    unused: new Date(t - UNUSED_DESIGN_DAYS * 24 * HOUR),
    unfinished: new Date(t - UNFINISHED_UPLOAD_HOURS * HOUR),
    orphan: new Date(t - ORPHAN_BLOB_HOURS * HOUR),
  };
}

/**
 * The stored files to delete: older than the cutoff and not `known` (a
 * design_file row's pathname, or a legacy cart line's inline design).
 * Recent ones are left alone: their row may still be on its way.
 */
export function orphanPathnames(
  blobs: { pathname: string; uploadedAt: Date }[],
  known: ReadonlySet<string>,
  cutoff: Date,
): string[] {
  return blobs
    .filter((b) => b.uploadedAt < cutoff && !known.has(b.pathname))
    .map((b) => b.pathname);
}

/**
 * Whether a request carries Vercel Cron's `Authorization: Bearer
 * <CRON_SECRET>`. With no secret configured nobody is let in.
 */
export function isCronAuthorized(
  authorization: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || !authorization) return false;
  const expected = `Bearer ${secret}`;
  if (authorization.length !== expected.length) return false;
  // Constant time: compare every character.
  let diff = 0;
  for (let i = 0; i < expected.length; i++)
    diff |= authorization.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
