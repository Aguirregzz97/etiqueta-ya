"use server";

// Account cart: every action re-checks the session and re-validates input
// with the kind schemas, applies a pure operation from ./ops to the stored
// lines, and writes only the rows that changed.
import { and, asc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cartItem } from "@/lib/db/schema";
import type { Requester } from "@/lib/design-files/access";
import {
  claimGuestDesignFiles,
  getRequester,
  usableDesignFileIds,
} from "@/lib/design-files/server";
import { designFileIdOf } from "./kinds/digital-label";
import { parseItems, parseNewItem } from "./kinds";
import {
  addLine,
  diffLines,
  mergeLines,
  removeLine,
  replaceLine,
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
    ...updates.map(({ id, quantity, kind, config }) =>
      db.update(cartItem).set({ quantity, kind, config }).where(mine(id)),
    ),
    ...deletes.map((id) => db.delete(cartItem).where(mine(id))),
  ];
  if (queries.length > 0) {
    await db.batch(queries as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  }
}

type ChangeResult =
  { ok: true; items: CartItem[] } | { ok: false; error: CartError };

async function mutate(
  change: (
    items: CartItem[],
    who: Requester,
  ) => Promise<ChangeResult> | ChangeResult,
  options: { claimGuestDesigns?: boolean } = {},
): Promise<CartActionResult> {
  const who = await getRequester();
  if (!who.userId) return { ok: false, error: "unauthorized" };
  try {
    if (options.claimGuestDesigns) {
      await claimGuestDesignFiles(who.userId, who.guestId);
    }
    const before = await load(who.userId);
    const result = await change(before, who);
    if (!result.ok) return result;
    await save(who.userId, before, result.items);
    return { ok: true, items: result.items };
  } catch (error) {
    unstable_rethrow(error);
    console.error("cart: could not update the cart:", error);
    return { ok: false, error: "server" };
  }
}

/** Whether every item's design file (if any) may be used by `who`. */
async function designsUsable(
  items: { kind: string; config: unknown }[],
  who: Requester,
) {
  const ids = items
    .map(designFileIdOf)
    .filter((id): id is string => id !== null);
  const usable = await usableDesignFileIds(ids, who);
  return (item: { kind: string; config: unknown }) => {
    const id = designFileIdOf(item);
    return id === null || usable.has(id);
  };
}

export async function getCart(): Promise<CartActionResult> {
  return mutate((items) => ({ ok: true, items }), { claimGuestDesigns: true });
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
  return mutate(async (items, who) =>
    (await designsUsable([item], who))(item)
      ? addLine(items, item, maker)
      : { ok: false, error: "invalid" },
  );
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

export async function replaceCartItem(
  lineId: unknown,
  input: unknown,
): Promise<CartActionResult> {
  const item = parseNewItem(input);
  if (typeof lineId !== "string" || !item) {
    return { ok: false, error: "invalid" };
  }
  return mutate(async (items, who) => {
    if (!items.some((line) => line.id === lineId)) {
      return { ok: false, error: "invalid" };
    }
    if (!(await designsUsable([item], who))(item)) {
      return { ok: false, error: "invalid" };
    }
    return { ok: true, items: replaceLine(items, lineId, item) };
  });
}

/** Moves a guest cart into the account cart (same-line rule, 50-line cap). */
export async function mergeGuestCart(
  guestItems: unknown,
): Promise<CartActionResult> {
  const incoming = parseItems(guestItems);
  return mutate(
    async (items, who) => {
      const usable = await designsUsable(incoming, who);
      return {
        ok: true,
        items: mergeLines(items, incoming.filter(usable), make).items,
      };
    },
    { claimGuestDesigns: true },
  );
}
