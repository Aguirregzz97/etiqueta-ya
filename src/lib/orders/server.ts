import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cartItem, order, orderLine } from "@/lib/db/schema";
import { canUseDesignFile, type Requester } from "@/lib/design-files/access";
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

/** Paid lines leave a signed-in customer's cart (guests: on the order page). */
export async function removeOrderedCartLines(paid: OrderRecord) {
  const ids = paid.lines.map((l) => l.cartLineId);
  if (!paid.ownerUserId || ids.length === 0) return;
  await getDb()
    .delete(cartItem)
    .where(
      and(eq(cartItem.userId, paid.ownerUserId), inArray(cartItem.id, ids)),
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
