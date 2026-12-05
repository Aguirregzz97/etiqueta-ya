"use server";

// Account cart: every action re-checks the session and re-validates input
// with the kind schemas, applies a pure operation from ./ops to the stored
// lines, and writes only the rows that changed.
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cartItem } from "@/lib/db/schema";
import type { Requester } from "@/lib/design-files/access";
import {
  claimGuestDesignFiles,
  clearGuestId,
  getRequester,
  usableDesignFileIds,
} from "@/lib/design-files/server";
import { paidCartLineIds } from "@/lib/orders/match";
import { claimGuestOrders, paidLinesForOwner } from "@/lib/orders/server";
import { PRODUCTS } from "@/lib/catalog/products";
import { getSettings } from "@/lib/settings/server";
import { stalePack, type CatalogConfig } from "./kinds/catalog";
import { designFileIdOf } from "./kinds/digital-label";
import { parseItems, parseNewItem } from "./kinds";
import {
  addLine,
  canReplaceLine,
  diffLines,
  mergeLines,
  removeLine,
  replaceLine,
  setLineQuantity,
  type LineMaker,
} from "./ops";
import { loadAccountCart } from "./server";
import type { CartItem, NewCartItem } from "./types";

export type CartError = "unauthorized" | "invalid" | "full" | "server";

export type CartActionResult =
  | {
      ok: true;
      items: CartItem[];
      /** Guest lines left out of a merge because their design wasn't usable. */
      dropped?: number;
    }
  | { ok: false; error: CartError };

const make: LineMaker = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};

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
  | { ok: true; items: CartItem[]; dropped?: number }
  | { ok: false; error: CartError };

async function mutate(
  change: (
    items: CartItem[],
    who: Requester,
  ) => Promise<ChangeResult> | ChangeResult,
  options: { clearGuestCookie?: boolean } = {},
): Promise<CartActionResult> {
  const who = await getRequester();
  if (!who.userId) return { ok: false, error: "unauthorized" };
  try {
    // The guest cookie is about to go: move this browser's guest orders to
    // the account first, or /pedido/<id> would stop working for them. Before
    // any change, so a failure leaves both the cart and the cookie as they were.
    if (options.clearGuestCookie && who.guestId) {
      await claimGuestOrders(who.userId, who.guestId);
    }
    const before = await loadAccountCart(who.userId);
    const result = await change(before, who);
    if (!result.ok) return result;
    await save(who.userId, before, result.items);
    // Guest uploads were claimed (or are abandoned): later anonymous uploads
    // in this browser must get a fresh guest id, never this one again.
    if (options.clearGuestCookie && who.guestId) await clearGuestId();
    return result.dropped === undefined
      ? { ok: true, items: result.items }
      : { ok: true, items: result.items, dropped: result.dropped };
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
  // Signed in: the guest cookie is no longer needed. Guest designs are only
  // claimed by mergeGuestCart, for the items actually merged.
  return mutate((items) => ({ ok: true, items }), { clearGuestCookie: true });
}

export async function addCartItem(
  input: unknown,
  lineId?: unknown,
): Promise<CartActionResult> {
  const item = parseNewItem(input);
  if (!item) return { ok: false, error: "invalid" };
  if (await outdatedPack(item)) return { ok: false, error: "invalid" };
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

/** A blank-sheet pack added from a page opened before the size changed. */
async function outdatedPack(item: NewCartItem): Promise<boolean> {
  if (item.kind !== "catalog") return false;
  const config = item.config as CatalogConfig;
  const variant = PRODUCTS.find((p) => p.slug === config.slug)?.variants.find(
    (v) => v.id === config.variantId,
  );
  if (!variant) return false;
  const { settings } = await getSettings();
  return stalePack(config, variant, settings) !== null;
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
    if (!canReplaceLine(items, lineId, item)) {
      return { ok: false, error: "invalid" };
    }
    if (!(await designsUsable([item], who))(item)) {
      return { ok: false, error: "invalid" };
    }
    return { ok: true, items: replaceLine(items, lineId, item) };
  });
}

/**
 * Moves a guest cart into the account cart (same-line rule, 50-line cap).
 *
 * The guest's orders move to the account first (in `mutate`, as on any
 * signed-in `getCart`, so `/pedido/<id>` keeps working once signed in), and
 * guest lines those orders already paid for are skipped. Only the design files referenced by the incoming guest items are
 * claimed (owner_guest_id -> user), so other uploads made from a shared
 * browser are never taken over. Afterwards the `ey_guest` cookie is deleted,
 * so the next anonymous upload in this browser gets a fresh guest id.
 */
export async function mergeGuestCart(
  guestItems: unknown,
): Promise<CartActionResult> {
  const parsed = parseItems(guestItems);
  return mutate(
    async (items, who) => {
      let incoming = parsed;
      if (who.userId && who.guestId) {
        // mutate already moved the guest's orders to the account.
        const paid = new Set(
          paidCartLineIds(await paidLinesForOwner(who.userId), incoming),
        );
        // Already paid: not merged, and not counted as dropped (that count is
        // for unusable designs).
        incoming = incoming.filter((item) => !paid.has(item.id));
      }
      const ids = incoming
        .map(designFileIdOf)
        .filter((id): id is string => id !== null);
      if (who.userId) await claimGuestDesignFiles(who.userId, who.guestId, ids);
      const usable = await designsUsable(incoming, who);
      const accepted = incoming.filter(usable);
      return {
        ok: true,
        items: mergeLines(items, accepted, make).items,
        dropped: incoming.length - accepted.length,
      };
    },
    { clearGuestCookie: true },
  );
}
