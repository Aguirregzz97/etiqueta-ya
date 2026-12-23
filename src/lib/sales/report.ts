import "server-only";
// The sales dashboard's data for a period: paid orders and their lines for
// the period and the one before, refunds, and the open orders now.
import { and, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { order, orderEvent, orderLine } from "@/lib/db/schema";
import { stageCounts } from "@/lib/orders/admin";
import { isFulfillment } from "@/lib/shipping/delivery";
import {
  buckets,
  byKind,
  operations,
  refundsIn,
  summarize,
  topProducts,
  type RefundRow,
  type SaleOrder,
} from "./aggregate";
import {
  choices,
  customerKey,
  customers,
  normalEmail,
  sameGuest,
  type Customer,
} from "./insights";
import { periodRanges, type PeriodId, type Range } from "./periods";

/** Paid, not refunded orders paid in the range, with their lines. */
async function salesIn(range: Range): Promise<SaleOrder[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: order.id,
      paidAt: order.paidAt,
      totalCentavos: order.totalCentavos,
      fulfillment: order.fulfillment,
      stage: order.stage,
      email: order.email,
      name: order.name,
      userId: order.ownerUserId,
      guestId: order.ownerGuestId,
    })
    .from(order)
    .where(
      and(
        eq(order.status, "paid"),
        ne(order.stage, "refunded"),
        gte(order.paidAt, range.start),
        lt(order.paidAt, range.end),
      ),
    );
  if (rows.length === 0) return [];
  const lines = await db
    .select({
      orderId: orderLine.orderId,
      kind: orderLine.kind,
      title: orderLine.title,
      config: orderLine.config,
      quantity: orderLine.quantity,
      unitCentavos: orderLine.unitCentavos,
      fixedCentavos: orderLine.fixedCentavos,
      printSpec: orderLine.printSpec,
    })
    .from(orderLine)
    .where(
      inArray(
        orderLine.orderId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => ({
    id: r.id,
    paidAt: r.paidAt!,
    totalCentavos: r.totalCentavos,
    fulfillment: isFulfillment(r.fulfillment) ? r.fulfillment : "pickup",
    stage: r.stage,
    lines: lines.filter((l) => l.orderId === r.id),
    customer: {
      key: customerKey({ ...r, orderId: r.id }),
      name: r.name,
      email: r.email,
      userId: r.userId,
      guestId: r.guestId,
    },
  }));
}

/** Ids per query, well under Postgres's bind parameter limit. */
const CHUNK = 1000;
const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) =>
    list.slice(i * CHUNK, (i + 1) * CHUNK),
  );

/**
 * Who among these customers paid an order before `before` (any paid order,
 * refunded or not: they were customers). Matched by account or email (any
 * case), or by guest id when the emails don't disagree (`sameGuest`: the
 * id is a shared browser's cookie) — the same rule `customers` groups by.
 * Each query returns only the distinct keys that matched, in chunks, so a
 * year of customers stays small.
 */
async function returningMatcher(
  orders: SaleOrder[],
  before: Date,
): Promise<(c: Customer) => boolean> {
  const people = orders.flatMap((o) => (o.customer ? [o.customer] : []));
  const emails = [
    ...new Set(people.flatMap((c) => normalEmail(c.email) ?? [])),
  ];
  const users = [...new Set(people.flatMap((c) => c.userId ?? []))];
  const guests = [...new Set(people.flatMap((c) => c.guestId ?? []))];
  const db = getDb();
  const paidBefore = and(eq(order.status, "paid"), lt(order.paidAt, before));
  const emailKey = sql<string>`lower(trim(${order.email}))`;
  const [emailRows, userRows, guestRows] = await Promise.all([
    Promise.all(
      chunks(emails).map((list) =>
        db
          .selectDistinct({ email: emailKey })
          .from(order)
          .where(and(paidBefore, inArray(emailKey, list))),
      ),
    ),
    Promise.all(
      chunks(users).map((list) =>
        db
          .selectDistinct({ userId: order.ownerUserId })
          .from(order)
          .where(and(paidBefore, inArray(order.ownerUserId, list))),
      ),
    ),
    Promise.all(
      chunks(guests).map((list) =>
        db
          .selectDistinct({ guestId: order.ownerGuestId, email: emailKey })
          .from(order)
          .where(and(paidBefore, inArray(order.ownerGuestId, list))),
      ),
    ),
  ]);
  const seenEmails = new Set(emailRows.flat().map((r) => r.email));
  const seenUsers = new Set(userRows.flat().map((r) => r.userId));
  // Per guest id, the emails its earlier orders had (null: none).
  const guestEmails = new Map<string, (string | null)[]>();
  for (const r of guestRows.flat()) {
    if (!r.guestId) continue;
    const list = guestEmails.get(r.guestId) ?? [];
    list.push(r.email || null);
    guestEmails.set(r.guestId, list);
  }
  return (c) => {
    const email = normalEmail(c.email);
    if (email && seenEmails.has(email)) return true;
    if (c.userId && seenUsers.has(c.userId)) return true;
    if (!c.guestId) return false;
    return (guestEmails.get(c.guestId) ?? []).some((e) => sameGuest(email, e));
  };
}

/** Every refund event of orders that are still refunded. */
async function refundEvents(): Promise<RefundRow[]> {
  return getDb()
    .select({
      orderId: orderEvent.orderId,
      at: orderEvent.createdAt,
      totalCentavos: order.totalCentavos,
    })
    .from(orderEvent)
    .innerJoin(order, eq(order.id, orderEvent.orderId))
    .where(and(eq(orderEvent.kind, "refund"), eq(order.stage, "refunded")));
}

export async function getSalesReport(period: PeriodId, now = new Date()) {
  const ranges = periodRanges(period, now);
  const [current, previous, refundRows, open] = await Promise.all([
    salesIn(ranges.current),
    salesIn(ranges.previous),
    refundEvents(),
    stageCounts(),
  ]);
  const isReturning = await returningMatcher(current, ranges.current.start);
  const refunds = refundsIn(refundRows, ranges.current);
  const previousRefunds = refundsIn(refundRows, ranges.previous);
  const series = buckets(current, ranges.current, ranges.bucket);
  const before = buckets(previous, ranges.previous, ranges.bucket);
  return {
    ranges: {
      label: ranges.label,
      previousLabel: ranges.previousLabel,
      bucket: ranges.bucket,
      // Days (or months) the previous period has past the current one's
      // length: in the totals, not on the chart.
      extraPrevious: Math.max(0, before.length - series.length),
    },
    current: summarize(current, refunds),
    previous: summarize(previous, previousRefunds),
    // The previous period lines up by position (day 1 with day 1, …).
    series: series.map((b, i) => ({
      label: b.label,
      current: b.salesCentavos / 100,
      orders: b.orders,
      // The line ends where the previous period does (no fake $0).
      previous: i < before.length ? before[i].salesCentavos / 100 : null,
    })),
    byKind: byKind(current),
    topProducts: topProducts(current),
    operations: operations(current),
    customers: customers(current, isReturning),
    choices: choices(current),
    open: {
      new: open.new,
      inProduction: open.in_production,
      ready: open.ready,
    },
  };
}

export type SalesReport = Awaited<ReturnType<typeof getSalesReport>>;
