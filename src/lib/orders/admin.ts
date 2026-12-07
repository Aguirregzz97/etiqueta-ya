import "server-only";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { order, orderEvent, orderLine } from "@/lib/db/schema";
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
  lineCount: number;
  emailProblem: boolean;
}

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

/** Paid orders in one stage, newest first; a search looks across all stages. */
export async function listAdminOrders(opts: {
  stage: Stage;
  q?: string;
  limit: number;
}): Promise<AdminOrderRow[]> {
  const search = parseOrderSearch(opts.q);
  const filter =
    search?.kind === "number"
      ? eq(order.number, search.number)
      : search?.kind === "text"
        ? or(
            ilike(order.name, search.pattern),
            ilike(order.email, search.pattern),
            ilike(order.phone, search.pattern),
          )
        : eq(order.stage, opts.stage);
  const rows = await getDb()
    .select({
      id: order.id,
      number: order.number,
      name: order.name,
      email: order.email,
      paidAt: order.paidAt,
      totalCentavos: order.totalCentavos,
      stage: order.stage,
      // The outer order is qualified by hand: in a single-table select Drizzle
      // renders `${order.id}` unqualified, which would bind to the subquery.
      lineCount: sql<number>`(select count(*)::int from ${orderLine} l where l.order_id = "order"."id")`,
      emailProblem: sql<boolean>`(${order.notifiedAt} is null
        or exists (
          select 1 from ${orderEvent} e
          where e.order_id = "order"."id" and e.kind = 'paid'
            and e.email_sent_at is null)
        or exists (
          select 1 from ${orderEvent} e
          where e.order_id = "order"."id" and e.kind = 'advance'
            and e.email_sent_at is null
            and not exists (
              select 1 from ${orderEvent} n
              where n.order_id = e.order_id
                and (n.created_at, n.id) > (e.created_at, e.id))))`,
    })
    .from(order)
    .where(and(eq(order.status, "paid"), filter))
    .orderBy(desc(order.paidAt))
    .limit(opts.limit);
  return rows.map((r) => ({ ...r, stage: isStage(r.stage) ? r.stage : "new" }));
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
