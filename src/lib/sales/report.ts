import "server-only";
// The sales dashboard's data for a period: paid orders and their lines for
// the period and the one before, refunds, and the open orders now.
import { and, eq, gte, inArray, lt, ne } from "drizzle-orm";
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
  }));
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
    open: {
      new: open.new,
      inProduction: open.in_production,
      ready: open.ready,
    },
  };
}

export type SalesReport = Awaited<ReturnType<typeof getSalesReport>>;
