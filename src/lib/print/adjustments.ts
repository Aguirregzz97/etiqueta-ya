import "server-only";
// Staff's saved print corrections (print_adjustment): laser sheets (move
// and bleed) and digital planillas (space between labels and bleed). Read
// them per order or one version, and add the next version.
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import { printAdjustment, user } from "@/lib/db/schema";
import type { PlanillaAdjust } from "./planilla-adjust";
import type { SheetAdjust, SheetAdjustVersion } from "./sheet-adjust";

/** A saved version; `gapMm` is set only on digital planillas. */
export type SavedVersion = SheetAdjustVersion & { gapMm: number | null };

/** Every saved version of an order's sheets, by line position, oldest first. */
export async function listAdjustments(
  orderId: string,
): Promise<Map<number, SavedVersion[]>> {
  const rows = await getDb()
    .select({
      position: printAdjustment.position,
      version: printAdjustment.version,
      offsetXMm: printAdjustment.offsetXMm,
      offsetYMm: printAdjustment.offsetYMm,
      bleedMm: printAdjustment.bleedMm,
      gapMm: printAdjustment.gapMm,
      note: printAdjustment.note,
      createdByName: user.name,
      createdAt: printAdjustment.createdAt,
    })
    .from(printAdjustment)
    .leftJoin(user, eq(user.id, printAdjustment.createdByUserId))
    .where(eq(printAdjustment.orderId, orderId))
    .orderBy(asc(printAdjustment.position), asc(printAdjustment.version));
  const byLine = new Map<number, SavedVersion[]>();
  for (const { position, createdAt, ...r } of rows) {
    const list = byLine.get(position) ?? [];
    list.push({ ...r, createdAt: createdAt.toISOString() });
    byLine.set(position, list);
  }
  return byLine;
}

async function getRow(orderId: string, position: number, version: number) {
  const [row] = await getDb()
    .select({
      offsetXMm: printAdjustment.offsetXMm,
      offsetYMm: printAdjustment.offsetYMm,
      bleedMm: printAdjustment.bleedMm,
      gapMm: printAdjustment.gapMm,
    })
    .from(printAdjustment)
    .where(
      and(
        eq(printAdjustment.orderId, orderId),
        eq(printAdjustment.position, position),
        eq(printAdjustment.version, version),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** One saved version of a laser line's sheet; null when it doesn't exist. */
export async function getAdjustment(
  orderId: string,
  position: number,
  version: number,
): Promise<SheetAdjust | null> {
  const row = await getRow(orderId, position, version);
  if (!row || row.gapMm !== null) return null;
  return {
    offsetXMm: row.offsetXMm,
    offsetYMm: row.offsetYMm,
    bleedMm: row.bleedMm,
  };
}

/** One saved version of a digital line's planilla; null when none. */
export async function getPlanillaAdjustment(
  orderId: string,
  position: number,
  version: number,
): Promise<PlanillaAdjust | null> {
  const row = await getRow(orderId, position, version);
  if (!row || row.gapMm === null) return null;
  return { gapMm: row.gapMm, bleedMm: row.bleedMm };
}

/**
 * Saves the line's next version (one more than its newest) and returns its
 * number. Two saves at once can pick the same number: the unique index
 * refuses one, which tries again.
 */
export async function addAdjustment(input: {
  orderId: string;
  position: number;
  /** A planilla's correction is stored with offsets 0 and its space. */
  adjust: SheetAdjust | PlanillaAdjust;
  note: string | null;
  createdByUserId: string;
}): Promise<number> {
  const { orderId, position, adjust, note, createdByUserId } = input;
  const sheet =
    "gapMm" in adjust
      ? { x: 0, y: 0, bleed: adjust.bleedMm, gap: adjust.gapMm }
      : {
          x: adjust.offsetXMm,
          y: adjust.offsetYMm,
          bleed: adjust.bleedMm,
          gap: null,
        };
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await getDb().execute(sql`
        insert into print_adjustment (
          id, order_id, position, version, offset_x_mm, offset_y_mm,
          bleed_mm, gap_mm, note, created_by_user_id
        )
        select ${crypto.randomUUID()}, ${orderId}, ${position},
          coalesce(max(version), 0) + 1, ${sheet.x}, ${sheet.y},
          ${sheet.bleed}, ${sheet.gap}::double precision, ${note},
          ${createdByUserId}
        from print_adjustment
        where order_id = ${orderId} and position = ${position}
        returning version`);
      return Number((result.rows[0] as { version: number }).version);
    } catch (error) {
      if (attempt < 2 && isUniqueViolation(error)) continue;
      throw error;
    }
  }
}
