import "server-only";
// Staff's saved print corrections of laser sheets (print_adjustment): read
// them per order or one version, and add the next version.
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import { printAdjustment, user } from "@/lib/db/schema";
import type { SheetAdjust, SheetAdjustVersion } from "./sheet-adjust";

/** Every saved version of an order's sheets, by line position, oldest first. */
export async function listAdjustments(
  orderId: string,
): Promise<Map<number, SheetAdjustVersion[]>> {
  const rows = await getDb()
    .select({
      position: printAdjustment.position,
      version: printAdjustment.version,
      offsetXMm: printAdjustment.offsetXMm,
      offsetYMm: printAdjustment.offsetYMm,
      bleedMm: printAdjustment.bleedMm,
      note: printAdjustment.note,
      createdByName: user.name,
      createdAt: printAdjustment.createdAt,
    })
    .from(printAdjustment)
    .leftJoin(user, eq(user.id, printAdjustment.createdByUserId))
    .where(eq(printAdjustment.orderId, orderId))
    .orderBy(asc(printAdjustment.position), asc(printAdjustment.version));
  const byLine = new Map<number, SheetAdjustVersion[]>();
  for (const { position, createdAt, ...r } of rows) {
    const list = byLine.get(position) ?? [];
    list.push({ ...r, createdAt: createdAt.toISOString() });
    byLine.set(position, list);
  }
  return byLine;
}

/** One saved version of a line's sheet; null when it doesn't exist. */
export async function getAdjustment(
  orderId: string,
  position: number,
  version: number,
): Promise<SheetAdjust | null> {
  const [row] = await getDb()
    .select({
      offsetXMm: printAdjustment.offsetXMm,
      offsetYMm: printAdjustment.offsetYMm,
      bleedMm: printAdjustment.bleedMm,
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

/**
 * Saves the line's next version (one more than its newest) and returns its
 * number. Two saves at once can pick the same number: the unique index
 * refuses one, which tries again.
 */
export async function addAdjustment(input: {
  orderId: string;
  position: number;
  adjust: SheetAdjust;
  note: string | null;
  createdByUserId: string;
}): Promise<number> {
  const { orderId, position, adjust, note, createdByUserId } = input;
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await getDb().execute(sql`
        insert into print_adjustment (
          id, order_id, position, version, offset_x_mm, offset_y_mm,
          bleed_mm, note, created_by_user_id
        )
        select ${crypto.randomUUID()}, ${orderId}, ${position},
          coalesce(max(version), 0) + 1, ${adjust.offsetXMm},
          ${adjust.offsetYMm}, ${adjust.bleedMm}, ${note}, ${createdByUserId}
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
