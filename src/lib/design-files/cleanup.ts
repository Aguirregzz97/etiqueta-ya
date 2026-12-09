import "server-only";
import { del, list } from "@vercel/blob";
import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import {
  CLEANUP_BATCH,
  cleanupCutoffs,
  orphanPathnames,
  type CleanupCutoffs,
} from "./cleanup-rules";
import { designsBlobToken } from "./server";

/**
 * A design nobody needs: not used by its owner for 30 days, on no order (any status: paid ones are print
 * files, pending ones may still be paid, any of them can be reordered), in
 * no signed-in cart, and older than the cutoff for its kind.
 */
function unusedWhere(alias: string, cutoffs: CleanupCutoffs) {
  const f = sql.raw(alias);
  // The columns are UTC without a time zone: compare with UTC strings (a
  // Date would be sent in the machine's local time).
  const unused = sql`${cutoffs.unused.toISOString()}::timestamp`;
  const unfinished = sql`${cutoffs.unfinished.toISOString()}::timestamp`;
  return sql`
    ((${f}.uploaded_at is not null
        and coalesce(${f}.last_used_at, ${f}.uploaded_at) < ${unused})
      or (${f}.uploaded_at is null and ${f}.created_at < ${unfinished}))
    and not exists (
      select 1 from order_line l where l.design_file_id = ${f}.id)
    and not exists (
      select 1 from cart_item c
      where c.config -> 'design' ->> 'designFileId' = ${f}.id)`;
}

/**
 * Deletes up to `limit` unused design rows, oldest first, and returns their
 * stored files' pathnames. One statement that re-checks the conditions on
 * the rows it deletes, so a design that just got into an order or cart
 * stays; one that does at the same moment makes the statement fail (the
 * order line's reference) and nothing is deleted until the next run.
 */
export async function deleteUnusedDesignRows(
  cutoffs: CleanupCutoffs,
  limit = CLEANUP_BATCH,
  dryRun = false,
): Promise<string[]> {
  const db = getDb();
  const result = dryRun
    ? await db.execute(sql`
        select f.pathname from design_file f
        where ${unusedWhere("f", cutoffs)}
        order by f.created_at limit ${limit}`)
    : await db.execute(sql`
        delete from design_file d
        where d.id in (
          select f.id from design_file f
          where ${unusedWhere("f", cutoffs)}
          order by f.created_at limit ${limit})
        and ${unusedWhere("d", cutoffs)}
        returning d.pathname`);
  return (result.rows as { pathname: string }[]).map((r) => r.pathname);
}

/** Legacy cart lines' inline designs (pathnames with no design row). */
async function legacyCartPathnames(): Promise<Set<string>> {
  const result = await getDb().execute(sql`
    select distinct config -> 'design' ->> 'pathname' as pathname
    from cart_item where config -> 'design' ->> 'pathname' is not null`);
  return new Set(
    (result.rows as { pathname: string }[]).map((r) => r.pathname),
  );
}

/** Which of `pathnames` belong to a design row. */
async function rowPathnames(pathnames: string[]): Promise<Set<string>> {
  if (pathnames.length === 0) return new Set();
  const rows = await getDb()
    .select({ pathname: designFile.pathname })
    .from(designFile)
    .where(inArray(designFile.pathname, pathnames));
  return new Set(rows.map((r) => r.pathname));
}

export interface CleanupReport {
  dryRun: boolean;
  /** Design rows deleted (or that would be). */
  designs: number;
  /** Their stored files deleted (fewer if the store refused; retried as orphans). */
  files: number;
  /** Stored files with no row, deleted. */
  orphans: number;
  errors: string[];
}

/**
 * The daily cleanup: unused designs (row, then file), then stored files
 * left without a row. Each step reports its error and the rest still runs;
 * whatever is left is picked up the next day.
 */
export async function cleanupDesignFiles({
  now = new Date(),
  dryRun = false,
}: { now?: Date; dryRun?: boolean } = {}): Promise<CleanupReport> {
  const report: CleanupReport = {
    dryRun,
    designs: 0,
    files: 0,
    orphans: 0,
    errors: [],
  };
  const token = designsBlobToken();
  if (!token) {
    report.errors.push("no Blob token for this environment");
    return report;
  }
  const cutoffs = cleanupCutoffs(now);

  // Rows first: once a row is gone nothing can start using its file, and
  // a file whose delete fails is an orphan the next step (or run) removes.
  let pathnames: string[] = [];
  try {
    pathnames = await deleteUnusedDesignRows(cutoffs, CLEANUP_BATCH, dryRun);
    report.designs = pathnames.length;
  } catch (error) {
    report.errors.push(`designs: ${String(error)}`);
  }
  if (pathnames.length > 0 && !dryRun) {
    try {
      await del(pathnames, { token });
      report.files = pathnames.length;
    } catch (error) {
      report.errors.push(`files: ${String(error)}`);
    }
  }

  try {
    const legacy = await legacyCartPathnames();
    let cursor: string | undefined;
    do {
      const page = await list({
        prefix: "designs/",
        limit: 1000,
        cursor,
        token,
      });
      const withRow = await rowPathnames(page.blobs.map((b) => b.pathname));
      const orphans = orphanPathnames(
        page.blobs,
        new Set([...withRow, ...legacy]),
        cutoffs.orphan,
      )
        // Just deleted above (the listing may predate the delete).
        .filter((p) => !pathnames.includes(p))
        .slice(0, CLEANUP_BATCH - report.orphans);
      if (orphans.length > 0 && !dryRun) await del(orphans, { token });
      report.orphans += orphans.length;
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor && report.orphans < CLEANUP_BATCH);
  } catch (error) {
    report.errors.push(`orphans: ${String(error)}`);
  }
  return report;
}
