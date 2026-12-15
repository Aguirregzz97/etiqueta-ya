import "server-only";
import { and, asc, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { orderEvent, user } from "@/lib/db/schema";
import type { Shipment } from "@/lib/shipping/delivery";
import { emailTracked, isStage, type EventKind, type Stage } from "./stages";

const idSchema = z.uuid();

export interface OrderEventRecord {
  id: string;
  kind: EventKind;
  stage: Stage;
  fromStage: Stage | null;
  byName: string | null;
  /** "estafeta" when Envia's tracking moved it. */
  source: string | null;
  /** Why staff moved by hand an order Estafeta tracks. */
  note: string | null;
  emailSentAt: Date | null;
  emailError: string | null;
  createdAt: Date;
}

/** The payment event (stage new); a second call does nothing. */
export async function ensurePaidEvent(orderId: string): Promise<void> {
  await getDb()
    .insert(orderEvent)
    .values({
      id: crypto.randomUUID(),
      orderId,
      kind: "paid",
      stage: "new",
    })
    .onConflictDoNothing();
}

export async function getPaidEvent(orderId: string) {
  const [row] = await getDb()
    .select({ id: orderEvent.id, emailSentAt: orderEvent.emailSentAt })
    .from(orderEvent)
    .where(and(eq(orderEvent.orderId, orderId), eq(orderEvent.kind, "paid")))
    .limit(1);
  return row ?? null;
}

export async function getEvent(eventId: string) {
  if (!idSchema.safeParse(eventId).success) return null;
  const [row] = await getDb()
    .select({
      id: orderEvent.id,
      orderId: orderEvent.orderId,
      kind: orderEvent.kind,
      stage: orderEvent.stage,
      emailSentAt: orderEvent.emailSentAt,
      emailError: orderEvent.emailError,
    })
    .from(orderEvent)
    .where(eq(orderEvent.id, eventId))
    .limit(1);
  if (!row || !isStage(row.stage)) return null;
  return { ...row, kind: row.kind as EventKind, stage: row.stage };
}

/**
 * True when the event's customer email may be (re)sent: the payment
 * confirmation always, an advance only while it is the order's latest event
 * (an older one is superseded by an undo or a newer move).
 */
export async function isResendableEvent(eventId: string): Promise<boolean> {
  const event = await getEvent(eventId);
  if (!event || !emailTracked(event)) return false;
  if (event.kind === "paid") return true;
  const [latest] = await getDb()
    .select({ id: orderEvent.id })
    .from(orderEvent)
    .where(eq(orderEvent.orderId, event.orderId))
    .orderBy(desc(orderEvent.createdAt), desc(orderEvent.id))
    .limit(1);
  return latest?.id === event.id;
}

export async function listEvents(orderId: string): Promise<OrderEventRecord[]> {
  const rows = await getDb()
    .select({
      id: orderEvent.id,
      kind: orderEvent.kind,
      stage: orderEvent.stage,
      fromStage: orderEvent.fromStage,
      byName: user.name,
      source: orderEvent.source,
      note: orderEvent.note,
      emailSentAt: orderEvent.emailSentAt,
      emailError: orderEvent.emailError,
      createdAt: orderEvent.createdAt,
    })
    .from(orderEvent)
    .leftJoin(user, eq(user.id, orderEvent.byUserId))
    .where(eq(orderEvent.orderId, orderId))
    .orderBy(asc(orderEvent.createdAt), asc(orderEvent.id));
  return rows.map((r) => ({
    ...r,
    kind: r.kind as EventKind,
    stage: isStage(r.stage) ? r.stage : "new",
    fromStage: isStage(r.fromStage) ? r.fromStage : null,
  }));
}

/** The stage a refunded order was refunded from (latest refund event). */
export async function latestRefundFrom(orderId: string): Promise<Stage | null> {
  const [row] = await getDb()
    .select({ fromStage: orderEvent.fromStage })
    .from(orderEvent)
    .where(and(eq(orderEvent.orderId, orderId), eq(orderEvent.kind, "refund")))
    .orderBy(desc(orderEvent.createdAt))
    .limit(1);
  return isStage(row?.fromStage) ? row.fromStage : null;
}

/**
 * Moves a paid order from `from` to `to` and records the event, in one
 * statement: if the order is no longer at `from`, nothing is written and
 * this returns null.
 */
export async function moveStage(input: {
  orderId: string;
  from: Stage;
  to: Stage;
  kind: "advance" | "undo" | "refund";
  /** Null when Estafeta's tracking moved it (`source` "estafeta"). */
  byUserId: string | null;
  /**
   * Carrier and tracking, stored when a shipping order moves forward to
   * "Enviado" (or straight to "Entregado" without them yet, a scan that
   * skipped "Enviado"). Going back to it (undo, un-refund) keeps what was
   * stored.
   */
  shipment?: Shipment;
  source?: "estafeta" | null;
  /** Why staff moved by hand an order Estafeta tracks. */
  note?: string | null;
  /**
   * The Estafeta scan behind the move: marked applied in this same
   * statement, so a scan is never left moved-but-unapplied.
   */
  scanId?: string | null;
}): Promise<string | null> {
  const id = crypto.randomUUID();
  const carrier = input.shipment?.carrier || null;
  const tracking = input.shipment?.trackingNumber || null;
  const result = await getDb().execute(sql`
    with moved as (
      update "order" set
        stage = ${input.to},
        carrier = case
          when ${input.kind} = 'advance' and fulfillment = 'shipping'
            and (${input.to} = 'ready' or (${input.to} = 'delivered' and carrier is null and ${carrier}::text is not null))
          then ${carrier} else carrier end,
        tracking_number = case
          when ${input.kind} = 'advance' and fulfillment = 'shipping'
            and (${input.to} = 'ready' or (${input.to} = 'delivered' and tracking_number is null and ${tracking}::text is not null))
          then ${tracking} else tracking_number end
      where id = ${input.orderId} and status = 'paid' and stage = ${input.from}
      returning id
    ),
    scanned as (
      update shipment_event set processed_at = now()
      where id = ${input.scanId ?? null}::text and exists (select 1 from moved)
    )
    insert into order_event (id, order_id, kind, stage, from_stage, by_user_id, source, note)
    select ${id}, moved.id, ${input.kind}, ${input.to}, ${input.from}, ${input.byUserId},
      ${input.source ?? null}, ${input.note ?? null}
    from moved
    returning id`);
  return result.rows.length > 0 ? id : null;
}

export async function markEventEmailed(eventId: string): Promise<void> {
  await getDb()
    .update(orderEvent)
    .set({ emailSentAt: new Date(), emailError: null })
    .where(and(eq(orderEvent.id, eventId), isNull(orderEvent.emailSentAt)));
}

export async function recordEventEmailError(
  eventId: string,
  error: string,
): Promise<void> {
  await getDb()
    .update(orderEvent)
    .set({ emailError: error.slice(0, 200) })
    .where(and(eq(orderEvent.id, eventId), isNull(orderEvent.emailSentAt)));
}

/**
 * Whether the customer already got a refund email for this order (another
 * refund event's): marking a refund again must not send a second one.
 */
export async function refundEmailSent(
  orderId: string,
  exceptEventId: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: orderEvent.id })
    .from(orderEvent)
    .where(
      and(
        eq(orderEvent.orderId, orderId),
        eq(orderEvent.kind, "refund"),
        isNotNull(orderEvent.emailSentAt),
        ne(orderEvent.id, exceptEventId),
      ),
    )
    .limit(1);
  return row !== undefined;
}
