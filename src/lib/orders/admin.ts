import "server-only";
import { trackingSummary } from "@/lib/shipping/tracking";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { order, orderEvent, orderLine } from "@/lib/db/schema";
import { isFulfillment, type Fulfillment } from "@/lib/shipping/delivery";
import { BOARD_STAGES, COLUMN_LIMIT } from "./board";
import { listEvents, type OrderEventRecord } from "./events";
import { parseOrderSearch } from "./search";
import { getOrder, getStripeWebhookAt } from "./server";
import { STAGES, isStage, type Stage } from "./stages";
import type { OrderRecord } from "./types";

export interface AdminOrderRow {
  id: string;
  number: number;
  name: string | null;
  email: string | null;
  paidAt: Date | null;
  totalCentavos: number;
  stage: Stage;
  fulfillment: Fulfillment;
  /** The CP shipping was quoted for (shipping orders). */
  shippingPostalCode: string | null;
  lineCount: number;
  emailProblem: boolean;
}

// Shared by the list and the board. The outer order is qualified by hand: in
// a single-table select Drizzle renders `${order.id}` unqualified, which
// would bind to the subquery.
const lineCountColumn = sql<number>`(select count(*)::int from ${orderLine} l where l.order_id = "order"."id")`;
const emailProblemColumn = sql<boolean>`(${order.notifiedAt} is null
  or exists (
    select 1 from ${orderEvent} e
    where e.order_id = "order"."id" and e.kind = 'paid'
      and e.email_sent_at is null)
  or exists (
    select 1 from ${orderEvent} e
    where e.order_id = "order"."id"
      and (e.kind = 'advance'
        -- Refunds marked before refund emails existed recorded nothing.
        or (e.kind = 'refund' and e.email_error is not null))
      and e.email_sent_at is null
      and not exists (
        select 1 from ${orderEvent} n
        where n.order_id = e.order_id
          and (n.created_at, n.id) > (e.created_at, e.id))))`;

export async function stageCounts(): Promise<Record<Stage, number>> {
  const rows = await getDb()
    .select({ stage: order.stage, n: count() })
    .from(order)
    .where(eq(order.status, "paid"))
    .groupBy(order.stage);
  const counts = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<
    Stage,
    number
  >;
  for (const row of rows) if (isStage(row.stage)) counts[row.stage] = row.n;
  return counts;
}

/**
 * Paid orders, newest first: one stage's, or a search's matches across all
 * stages (a search that parses to nothing matches nothing).
 */
export async function listAdminOrders(
  opts: { limit: number } & (
    { stage: Stage; q?: undefined } | { q: string; stage?: undefined }
  ),
): Promise<AdminOrderRow[]> {
  let filter;
  if (opts.q !== undefined) {
    const search = parseOrderSearch(opts.q);
    if (!search) return [];
    filter =
      search.kind === "number"
        ? eq(order.number, search.number)
        : or(
            ilike(order.name, search.pattern),
            ilike(order.email, search.pattern),
            ilike(order.phone, search.pattern),
          );
  } else {
    filter = eq(order.stage, opts.stage);
  }
  const rows = await getDb()
    .select({
      id: order.id,
      number: order.number,
      name: order.name,
      email: order.email,
      paidAt: order.paidAt,
      totalCentavos: order.totalCentavos,
      stage: order.stage,
      fulfillment: order.fulfillment,
      shippingPostalCode: order.shippingPostalCode,
      lineCount: lineCountColumn,
      emailProblem: emailProblemColumn,
    })
    .from(order)
    .where(and(eq(order.status, "paid"), filter))
    .orderBy(desc(order.paidAt))
    .limit(opts.limit);
  return rows.map((r) => ({
    ...r,
    stage: isStage(r.stage) ? r.stage : "new",
    fulfillment: isFulfillment(r.fulfillment) ? r.fulfillment : "pickup",
  }));
}

export interface AdminBoardRow extends AdminOrderRow {
  /** When the order entered its current stage. */
  stageSince: Date;
  /** The live Envia label's tracking number, if any. */
  labelTracking: string | null;
  /** A shipping order with a live Envia guía: Estafeta's scans move it. */
  tracked: boolean;
  /** Estafeta reports a problem, or no scan for days. */
  trackingWarning: string | null;
}

/**
 * The board's orders: up to `perStage` per column, oldest in its stage first
 * (one query per stage, so a pile-up in one can't crowd out another).
 */
export async function listBoardOrders(
  perStage: number = COLUMN_LIMIT,
): Promise<AdminBoardRow[]> {
  // When it entered its current stage: the latest forward move into it (the
  // payment for "new"). Undo and refund events don't count, so going back
  // after a mistaken click keeps the original age; paid_at for orders
  // without events.
  const stageSince = sql<Date>`coalesce(
    (select max(e.created_at) from ${orderEvent} e
      where e.order_id = "order"."id"
        and e.stage = "order"."stage"
        and e.kind in ('paid', 'advance')),
    ${order.paidAt},
    ${order.createdAt})`.mapWith(order.createdAt);
  const columns = await Promise.all(
    BOARD_STAGES.map((stage) =>
      getDb()
        .select({
          id: order.id,
          number: order.number,
          name: order.name,
          email: order.email,
          paidAt: order.paidAt,
          totalCentavos: order.totalCentavos,
          stage: order.stage,
          fulfillment: order.fulfillment,
          shippingPostalCode: order.shippingPostalCode,
          lineCount: lineCountColumn,
          emailProblem: emailProblemColumn,
          stageSince,
          labelTracking: sql<string | null>`(
            select s.tracking_number from order_shipment s
            where s.order_id = "order"."id" and s.status = 'created'
            limit 1)`,
          lastScan: sql<{
            status: string;
            location: string | null;
            at: string;
          } | null>`(
            select json_build_object('status', e.status, 'location', e.location, 'at', to_char(e.at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
            from shipment_event e
            join order_shipment s on s.id = e.shipment_id
            where s.order_id = "order"."id" and s.status = 'created'
            order by e.at desc, e.received_at desc
            limit 1)`,
        })
        .from(order)
        .where(and(eq(order.status, "paid"), eq(order.stage, stage)))
        .orderBy(stageSince)
        .limit(perStage),
    ),
  );
  const now = new Date();
  return columns.flat().map(({ lastScan, ...r }) => {
    const stage = isStage(r.stage) ? r.stage : "new";
    const fulfillment = isFulfillment(r.fulfillment) ? r.fulfillment : "pickup";
    const tracked = fulfillment === "shipping" && r.labelTracking !== null;
    const summary = trackingSummary({
      stage,
      tracked,
      lastScan: lastScan ? { ...lastScan, at: new Date(lastScan.at) } : null,
      shippedAt: stage === "ready" ? r.stageSince : null,
      now,
      ago: () => "",
    });
    return {
      ...r,
      stage,
      fulfillment,
      tracked,
      trackingWarning: summary?.warning ?? null,
    };
  });
}

/** A paid order with its history; null for anything else. */
export async function getAdminOrder(id: string): Promise<{
  order: OrderRecord;
  events: OrderEventRecord[];
  /** When a Stripe webhook for it last arrived (null: never). */
  webhookAt: Date | null;
} | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const found = await getOrder(id);
  if (!found || found.status !== "paid") return null;
  const [events, webhookAt] = await Promise.all([
    listEvents(id),
    getStripeWebhookAt(id),
  ]);
  return { order: found, events, webhookAt };
}
