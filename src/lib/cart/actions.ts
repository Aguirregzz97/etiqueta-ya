"use server";

// Account cart: every action re-checks the session and re-validates input
// with the kind schemas, applies a pure operation from ./ops to the stored
// lines, and writes only the rows that changed.
import { and, asc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { cartItem } from "@/lib/db/schema";
import { parseItems, parseNewItem } from "./kinds";
import {
  addLine,
  diffLines,
  mergeLines,
  removeLine,
  setLineQuantity,
  type LineMaker,
} from "./ops";
import type { CartItem } from "./types";

export type CartError = "unauthorized" | "invalid" | "full" | "server";

export type CartActionResult =
  { ok: true; items: CartItem[] } | { ok: false; error: CartError };

const make: LineMaker = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};

async function load(userId: string): Promise<CartItem[]> {
  const rows = await getDb()
    .select()
    .from(cartItem)
    .where(eq(cartItem.userId, userId))
    .orderBy(asc(cartItem.createdAt));
  // Rows whose product no longer exists (or no longer validates) are skipped.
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

async function save(userId: string, before: CartItem[], after: CartItem[]) {
  const db = getDb();
  const { inserts, updates, deletes } = diffLines(before, after);
  const mine = (id: string) =>
    and(eq(cartItem.id, id), eq(cartItem.userId, userId));
  const queries: BatchItem<"pg">[] = [
    ...inserts.map((item) =>
      db.insert(cartItem).values({
        id: item.id,
        userId,
        kind: item.kind,
        config: item.config,
        quantity: item.quantity,
        createdAt: new Date(item.addedAt),
      }),
    ),
    ...updates.map(({ id, quantity }) =>
      db.update(cartItem).set({ quantity }).where(mine(id)),
    ),
    ...deletes.map((id) => db.delete(cartItem).where(mine(id))),
  ];
  if (queries.length > 0) {
    await db.batch(queries as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  }
}

async function mutate(
  change: (
    items: CartItem[],
  ) => { ok: true; items: CartItem[] } | { ok: false; error: CartError },
): Promise<CartActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "unauthorized" };
  try {
    const before = await load(session.user.id);
    const result = change(before);
    if (!result.ok) return result;
    await save(session.user.id, before, result.items);
    return { ok: true, items: result.items };
  } catch (error) {
    unstable_rethrow(error);
    console.error("cart: could not update the cart:", error);
    return { ok: false, error: "server" };
  }
}

export async function getCart(): Promise<CartActionResult> {
  return mutate((items) => ({ ok: true, items }));
}

export async function addCartItem(
  input: unknown,
  lineId?: unknown,
): Promise<CartActionResult> {
  const item = parseNewItem(input);
  if (!item) return { ok: false, error: "invalid" };
  // The client's optimistic id, used only for a newly created line (a plain
  // insert: a primary-key collision fails instead of overwriting anything).
  const parsedId = z.uuid().safeParse(lineId);
  let clientId = parsedId.success ? parsedId.data : null;
  const maker: LineMaker = {
    ...make,
    id: () => {
      const id = clientId ?? make.id();
      clientId = null;
      return id;
    },
  };
  return mutate((items) => addLine(items, item, maker));
}

export async function setCartItemQuantity(
  id: string,
  quantity: number,
): Promise<CartActionResult> {
  if (typeof id !== "string" || typeof quantity !== "number") {
    return { ok: false, error: "invalid" };
  }
  return mutate((items) => ({
    ok: true,
    items: setLineQuantity(items, id, quantity),
  }));
}

export async function removeCartItem(id: string): Promise<CartActionResult> {
  if (typeof id !== "string") return { ok: false, error: "invalid" };
  return mutate((items) => ({ ok: true, items: removeLine(items, id) }));
}

/** Moves a guest cart into the account cart (same-line rule, 50-line cap). */
export async function mergeGuestCart(
  guestItems: unknown,
): Promise<CartActionResult> {
  const incoming = parseItems(guestItems);
  return mutate((items) => ({
    ok: true,
    items: mergeLines(items, incoming, make).items,
  }));
}
