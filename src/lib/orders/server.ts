import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cartItem, order, orderLine } from "@/lib/db/schema";
import { canUseDesignFile, type Requester } from "@/lib/design-files/access";
import { parseItems } from "@/lib/cart/kinds";
import { paidCartLineIds, type PaidLine } from "./match";
import { verifyOrderToken } from "./order-token";
import { isStage } from "./stages";
import type { OrderLineDraft, OrderRecord, OrderStatus } from "./types";
import type { WebhookDeps } from "./webhook";

const idSchema = z.uuid();

export async function insertOrder(input: {
  id: string;
  ownerUserId: string | null;
  ownerGuestId: string | null;
  email: string | null;
  totalCentavos: number;
  lines: OrderLineDraft[];
}): Promise<void> {
  const db = getDb();
  await db.batch([
    db.insert(order).values({
      id: input.id,
      status: "pending",
      ownerUserId: input.ownerUserId,
      ownerGuestId: input.ownerGuestId,
      email: input.email,
      totalCentavos: input.totalCentavos,
    }),
    db.insert(orderLine).values(
      input.lines.map((line) => ({
        id: crypto.randomUUID(),
        orderId: input.id,
        ...line,
      })),
    ),
  ]);
}

export async function setStripeSession(orderId: string, sessionId: string) {
  await getDb()
    .update(order)
    .set({ stripeSessionId: sessionId })
    .where(eq(order.id, orderId));
}

export async function cancelPendingOrder(orderId: string) {
  await getDb()
    .update(order)
    .set({ status: "canceled" })
    .where(and(eq(order.id, orderId), eq(order.status, "pending")));
}

export async function getOrder(id: string): Promise<OrderRecord | null> {
  if (!idSchema.safeParse(id).success) return null;
  const db = getDb();
  const [row] = await db.select().from(order).where(eq(order.id, id)).limit(1);
  if (!row) return null;
  const lines = await db
    .select()
    .from(orderLine)
    .where(eq(orderLine.orderId, id))
    .orderBy(asc(orderLine.position));
  return {
    id: row.id,
    number: row.number,
    status: row.status as OrderStatus,
    stage: isStage(row.stage) ? row.stage : "new",
    ownerUserId: row.ownerUserId,
    ownerGuestId: row.ownerGuestId,
    email: row.email,
    name: row.name,
    phone: row.phone,
    totalCentavos: row.totalCentavos,
    stripePaymentIntentId: row.stripePaymentIntentId,
    notifiedAt: row.notifiedAt,
    createdAt: row.createdAt,
    paidAt: row.paidAt,
    lines: lines.map((l) => ({
      cartLineId: l.cartLineId,
      position: l.position,
      kind: l.kind,
      title: l.title,
      details: l.details,
      quantity: l.quantity,
      unitCentavos: l.unitCentavos,
      designFileId: l.designFileId,
    })),
  };
}

/** The order when `who` placed it; null otherwise (same rule as design files). */
export async function findOrderForRequester(
  id: unknown,
  who: Requester,
): Promise<OrderRecord | null> {
  if (typeof id !== "string") return null;
  const found = await getOrder(id);
  return found && canUseDesignFile(found, who) ? found : null;
}

/**
 * The order behind a signed email link ("Ver mi pedido"): anyone holding the
 * email may see that paid order. Null when the token doesn't match.
 */
export async function findOrderForLink(
  id: unknown,
  token: unknown,
): Promise<OrderRecord | null> {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (typeof id !== "string" || !secret) return null;
  if (!idSchema.safeParse(id).success) return null;
  if (!verifyOrderToken(id, token, secret)) return null;
  const found = await getOrder(id);
  return found?.status === "paid" ? found : null;
}

export const transitionOrder: WebhookDeps["transition"] = async (
  id,
  from,
  to,
  fields,
) => {
  const updated = await getDb()
    .update(order)
    .set({ ...fields, status: to })
    .where(and(eq(order.id, id), eq(order.status, from)))
    .returning({ id: order.id });
  return updated.length > 0;
};

/** The cart lines an order was placed for, as frozen at checkout. */
export async function getPaidLines(orderId: string): Promise<PaidLine[]> {
  if (!idSchema.safeParse(orderId).success) return [];
  return getDb()
    .select({
      cartLineId: orderLine.cartLineId,
      kind: orderLine.kind,
      config: orderLine.config,
      quantity: orderLine.quantity,
    })
    .from(orderLine)
    .where(eq(orderLine.orderId, orderId));
}

/**
 * Paid lines leave a signed-in customer's cart (guests: on the order page),
 * but only lines still exactly as paid: one edited after checkout started
 * stays.
 */
export async function removeOrderedCartLines(paid: OrderRecord) {
  const userId = paid.ownerUserId;
  const ids = paid.lines.map((l) => l.cartLineId);
  if (!userId || ids.length === 0) return;
  const db = getDb();
  const [rows, paidLines] = await Promise.all([
    db
      .select()
      .from(cartItem)
      .where(and(eq(cartItem.userId, userId), inArray(cartItem.id, ids))),
    getPaidLines(paid.id),
  ]);
  // Parsed like loadAccountCart, so configs compare as checkout saw them.
  const items = parseItems(
    rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      config: row.config,
      quantity: row.quantity,
      addedAt: row.createdAt.toISOString(),
    })),
  );
  const remove = paidCartLineIds(paidLines, items);
  if (remove.length === 0) return;
  await db
    .delete(cartItem)
    .where(and(eq(cartItem.userId, userId), inArray(cartItem.id, remove)));
}

/**
 * Moves a guest's orders to the account that just signed in from the same
 * browser (same shared-browser model as the guest cart merge).
 */
export async function claimGuestOrders(
  userId: string,
  guestId: string,
): Promise<void> {
  await getDb()
    .update(order)
    .set({ ownerUserId: userId, ownerGuestId: null })
    .where(eq(order.ownerGuestId, guestId));
}

/** Lines of this account's paid (or payment-in-progress) orders. */
export async function paidLinesForOwner(userId: string): Promise<PaidLine[]> {
  return getDb()
    .select({
      cartLineId: orderLine.cartLineId,
      kind: orderLine.kind,
      config: orderLine.config,
      quantity: orderLine.quantity,
    })
    .from(orderLine)
    .innerJoin(order, eq(order.id, orderLine.orderId))
    .where(
      and(
        eq(order.ownerUserId, userId),
        inArray(order.status, ["paid", "awaiting_payment"]),
      ),
    );
}

export async function markNotified(orderId: string) {
  await getDb()
    .update(order)
    .set({ notifiedAt: new Date() })
    .where(and(eq(order.id, orderId), isNull(order.notifiedAt)));
}

/** Whether a paid (or payment-in-progress) order uses this design file. */
export async function isDesignFileOrdered(designFileId: string) {
  const rows = await getDb()
    .select({ id: orderLine.id })
    .from(orderLine)
    .innerJoin(order, eq(order.id, orderLine.orderId))
    .where(
      and(
        eq(orderLine.designFileId, designFileId),
        inArray(order.status, ["paid", "awaiting_payment"]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
