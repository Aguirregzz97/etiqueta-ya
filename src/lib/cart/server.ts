import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { cartItem } from "@/lib/db/schema";
import { parseItems } from "./kinds";
import type { CartItem } from "./types";

/** A signed-in customer's cart; rows that no longer validate are skipped. */
export async function loadAccountCart(userId: string): Promise<CartItem[]> {
  const rows = await getDb()
    .select()
    .from(cartItem)
    .where(eq(cartItem.userId, userId))
    .orderBy(asc(cartItem.createdAt));
  return parseItems(
    rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      config: row.config,
      quantity: row.quantity,
      addedAt: row.createdAt.toISOString(),
    })),
  );
}
