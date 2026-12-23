import "server-only";
import type { ShipLine } from "@/lib/shipping/packages";
import {
  MAX_SHIPPING_OFFERS,
  type ShippingOffer,
} from "@/lib/shipping/choices";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cartItem, designFile, order, orderLine } from "@/lib/db/schema";
import { canUseDesignFile, type Requester } from "@/lib/design-files/access";
import { parseItems } from "@/lib/cart/kinds";
import { paidCartLineIds, type PaidLine } from "./match";
import { verifyOrderToken } from "./order-token";
import type { LineImage } from "@/lib/cart/types";
import { lineImage } from "./line-image";
import { myDesignsFrom, type MyDesign } from "./my-designs";
import { MY_ORDERS_LIMIT, reorderHref } from "./reorder";
import { isStage, type Stage } from "./stages";
import { isFulfillment, type Fulfillment } from "@/lib/shipping/delivery";
import type { OrderLineDraft, OrderRecord, OrderStatus } from "./types";
import type { WebhookDeps } from "./webhook";

import type { OrderBilling } from "@/lib/invoicing/billing";

const idSchema = z.uuid();

export async function insertOrder(input: {
  id: string;
  ownerUserId: string | null;
  ownerGuestId: string | null;
  email: string | null;
  totalCentavos: number;
  fulfillment: Fulfillment;
  shippingCentavos: number;
  shippingPostalCode: string | null;
  shippingOffers: ShippingOffer[] | null;
  /** The signed-in customer's saved datos de facturación, if any. */
  billing?: OrderBilling | null;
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
      fulfillment: input.fulfillment,
      shippingCentavos: input.shippingCentavos,
      shippingPostalCode: input.shippingPostalCode,
      shippingOffers: input.shippingOffers,
      billing: input.billing ?? null,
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
    fulfillment: isFulfillment(row.fulfillment) ? row.fulfillment : "pickup",
    shippingCentavos: row.shippingCentavos,
    shippingPostalCode: row.shippingPostalCode,
    shippingQuote: row.shippingQuote ?? null,
    shippingOffers: row.shippingOffers ?? null,
    shippingIssue: row.shippingIssue,
    shippingAddress: row.shippingAddress ?? null,
    billing: row.billing ?? null,
    carrier: row.carrier,
    trackingNumber: row.trackingNumber,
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
      printSpec: orderLine.printSpec,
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
  const db = getDb();
  // The design files of those orders move too, so "Pedir de nuevo" works
  // from the account. Files first: the subquery finds them by the orders'
  // guest owner, which the second statement clears.
  const orderedFiles = db
    .select({ id: orderLine.designFileId })
    .from(orderLine)
    .innerJoin(order, eq(order.id, orderLine.orderId))
    .where(eq(order.ownerGuestId, guestId));
  await db.batch([
    db
      .update(designFile)
      .set({ ownerUserId: userId, ownerGuestId: null })
      .where(
        and(
          eq(designFile.ownerGuestId, guestId),
          inArray(designFile.id, orderedFiles),
        ),
      ),
    db
      .update(order)
      .set({ ownerUserId: userId, ownerGuestId: null })
      .where(eq(order.ownerGuestId, guestId)),
  ]);
}

export interface CustomerOrderRow {
  id: string;
  number: number;
  status: OrderStatus;
  stage: Stage;
  fulfillment: Fulfillment;
  /** Paid date, or when checkout started for a payment still in progress. */
  placedAt: Date;
  totalCentavos: number;
  lineCount: number;
  firstTitle: string | null;
  /** The first product's picture (its design for labels), if it has one. */
  image: LineImage | null;
  /**
   * Where "Pedir de nuevo" goes: the product's own page or editor when the
   * order has one product, the order page when several can be ordered again;
   * null when none can.
   */
  againHref: string | null;
}

/**
 * "Mis diseños": one entry per design file in the account's paid
 * custom-label orders, with its newest line (for "Pedir de nuevo") and how
 * many orders used it, newest first. Grouped in SQL, so every design and
 * every order counts however long the history (`myDesignsFrom`).
 */
export async function listDesignsForUser(userId: string): Promise<MyDesign[]> {
  const db = getDb();
  const placedAt = sql<Date>`coalesce("order"."paid_at", "order"."created_at")`;
  const designId = sql<string>`${orderLine.config}->'design'->>'designFileId'`;
  const mine = and(
    eq(order.ownerUserId, userId),
    eq(order.status, "paid"),
    inArray(orderLine.kind, ["digital-label", "laser-label"]),
    sql`${designId} is not null`,
  );
  const [newest, counts] = await Promise.all([
    db
      .selectDistinctOn([designId], {
        orderId: orderLine.orderId,
        orderNumber: order.number,
        placedAt,
        kind: orderLine.kind,
        config: orderLine.config,
        position: orderLine.position,
      })
      .from(orderLine)
      .innerJoin(order, eq(order.id, orderLine.orderId))
      .where(mine)
      .orderBy(designId, desc(placedAt), desc(orderLine.position)),
    db
      .select({
        designId,
        orders: sql<number>`count(distinct ${orderLine.orderId})::int`,
      })
      .from(orderLine)
      .innerJoin(order, eq(order.id, orderLine.orderId))
      .where(mine)
      .groupBy(designId),
  ]);
  return myDesignsFrom(
    newest.map((r) => ({ ...r, placedAt: new Date(r.placedAt) })),
    new Map(counts.map((c) => [c.designId, c.orders])),
  );
}

/** How many orders "Mis pedidos" lists (paid and in progress). */

export async function countOrdersForUser(userId: string): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(order)
    .where(
      and(
        eq(order.ownerUserId, userId),
        inArray(order.status, ["paid", "awaiting_payment"]),
      ),
    );
  return row?.n ?? 0;
}

/** "Mis pedidos": this account's placed orders, newest first (a page). */
export async function listOrdersForUser(
  userId: string,
  limit = MY_ORDERS_LIMIT,
  offset = 0,
): Promise<CustomerOrderRow[]> {
  const db = getDb();
  // Hand-qualified: in a single-table select Drizzle renders columns
  // unqualified.
  const placedAt = sql<Date>`coalesce("order"."paid_at", "order"."created_at")`;
  const rows = await db
    .select({
      id: order.id,
      number: order.number,
      status: order.status,
      stage: order.stage,
      fulfillment: order.fulfillment,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      totalCentavos: order.totalCentavos,
    })
    .from(order)
    .where(
      and(
        eq(order.ownerUserId, userId),
        inArray(order.status, ["paid", "awaiting_payment"]),
      ),
    )
    .orderBy(desc(placedAt), desc(order.id))
    .limit(limit)
    .offset(offset);
  if (rows.length === 0) return [];
  const lines = await db
    .select({
      orderId: orderLine.orderId,
      kind: orderLine.kind,
      config: orderLine.config,
      position: orderLine.position,
      title: orderLine.title,
    })
    .from(orderLine)
    .where(
      inArray(
        orderLine.orderId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(orderLine.position));
  const linesByOrder = new Map<string, typeof lines>();
  for (const line of lines) {
    const list = linesByOrder.get(line.orderId) ?? [];
    list.push(line);
    linesByOrder.set(line.orderId, list);
  }
  return rows.map((r) => {
    const own = linesByOrder.get(r.id) ?? [];
    const hrefs = own
      .map((line) => reorderHref(r.id, line))
      .filter((href): href is string => href !== null);
    const againHref =
      r.status !== "paid" || hrefs.length === 0
        ? null
        : own.length === 1
          ? hrefs[0]
          : `/pedido/${r.id}#pedir-de-nuevo`;
    return {
      id: r.id,
      number: r.number,
      status: r.status as OrderStatus,
      stage: isStage(r.stage) ? r.stage : "new",
      fulfillment: isFulfillment(r.fulfillment) ? r.fulfillment : "pickup",
      placedAt: r.paidAt ?? r.createdAt,
      totalCentavos: r.totalCentavos,
      lineCount: own.length,
      firstTitle: own[0]?.title ?? null,
      // The account's own designs: it may fetch their thumbnails.
      image: own[0] ? lineImage(own[0].kind, own[0].config, true) : null,
      againHref,
    };
  });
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

/** The order's lines as shipping needs them (kind, config, quantity). */
export async function getShipLines(orderId: string): Promise<ShipLine[]> {
  return getDb()
    .select({
      kind: orderLine.kind,
      config: orderLine.config,
      quantity: orderLine.quantity,
    })
    .from(orderLine)
    .where(eq(orderLine.orderId, orderId))
    .orderBy(asc(orderLine.position));
}

/**
 * Appends a shipping offer made while the order is being paid, keeping the
 * newest MAX_SHIPPING_OFFERS. One statement, so offers recorded at the same
 * time (an address edited mid-quote) are all kept. False when the order is
 * no longer pending.
 */
export async function addShippingOffer(
  orderId: string,
  offer: ShippingOffer,
): Promise<boolean> {
  const result = await getDb().execute(sql`
    update "order" set shipping_offers = (
      select coalesce(jsonb_agg(e order by n), '[]'::jsonb) from (
        select e, n from jsonb_array_elements(
          coalesce(shipping_offers, '[]'::jsonb) ||
            jsonb_build_array(${JSON.stringify(offer)}::jsonb)
        ) with ordinality as t(e, n)
        order by n desc limit ${MAX_SHIPPING_OFFERS}
      ) newest
    )
    where id = ${orderId} and status = 'pending'
    returning id`);
  return result.rows.length > 0;
}

/** The newest shipping offer recorded for an order (what Stripe should show). */
export async function newestShippingOffer(
  orderId: string,
): Promise<ShippingOffer | null> {
  const [row] = await getDb()
    .select({ offers: order.shippingOffers })
    .from(order)
    .where(eq(order.id, orderId))
    .limit(1);
  return row?.offers?.at(-1) ?? null;
}

/** The Checkout Session started for this order, if any. */
export async function getStripeSessionId(
  orderId: string,
): Promise<string | null> {
  if (!idSchema.safeParse(orderId).success) return null;
  const [row] = await getDb()
    .select({ id: order.stripeSessionId })
    .from(order)
    .where(eq(order.id, orderId))
    .limit(1);
  return row?.id ?? null;
}

/** Records that a verified Stripe webhook for this order arrived. */
export async function markStripeWebhookSeen(orderId: string): Promise<void> {
  if (!idSchema.safeParse(orderId).success) return;
  await getDb()
    .update(order)
    .set({ stripeWebhookAt: new Date() })
    .where(eq(order.id, orderId));
}

export async function getStripeWebhookAt(
  orderId: string,
): Promise<Date | null> {
  if (!idSchema.safeParse(orderId).success) return null;
  const [row] = await getDb()
    .select({ at: order.stripeWebhookAt })
    .from(order)
    .where(eq(order.id, orderId))
    .limit(1);
  return row?.at ?? null;
}

/** A paid order line's design thumbnail (a data URL), or null. */
export async function getLineThumbnail(
  orderId: string,
  position: number,
): Promise<string | null> {
  if (!idSchema.safeParse(orderId).success) return null;
  const [row] = await getDb()
    .select({ thumbnail: designFile.thumbnail })
    .from(orderLine)
    .innerJoin(order, eq(order.id, orderLine.orderId))
    .innerJoin(designFile, eq(designFile.id, orderLine.designFileId))
    .where(
      and(
        eq(orderLine.orderId, orderId),
        eq(orderLine.position, position),
        eq(order.status, "paid"),
      ),
    )
    .limit(1);
  return row?.thumbnail ?? null;
}

/**
 * The lines of an order whose design has a stored thumbnail, with the
 * design's size (for drawing it at its proportion in emails), by position.
 */
export async function getLineThumbSizes(
  orderId: string,
): Promise<
  Record<number, { widthPx: number | null; heightPx: number | null }>
> {
  if (!idSchema.safeParse(orderId).success) return {};
  const rows = await getDb()
    .select({
      position: orderLine.position,
      widthPx: designFile.widthPx,
      heightPx: designFile.heightPx,
    })
    .from(orderLine)
    .innerJoin(designFile, eq(designFile.id, orderLine.designFileId))
    .where(
      and(eq(orderLine.orderId, orderId), isNotNull(designFile.thumbnail)),
    );
  return Object.fromEntries(
    rows.map((r) => [r.position, { widthPx: r.widthPx, heightPx: r.heightPx }]),
  );
}
