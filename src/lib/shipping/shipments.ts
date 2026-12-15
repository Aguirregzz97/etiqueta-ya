import "server-only";
// The order_shipment rows (labels bought through Envia).
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import { order, orderShipment } from "@/lib/db/schema";
import type { ShippingAddress } from "./delivery";
import { orderTrackingUrl, type ShipmentStatus } from "./label";
import type { Parcel } from "./packages";

export type ShipmentRow = typeof orderShipment.$inferSelect & {
  status: ShipmentStatus;
  parcels: Parcel[];
};

export async function listShipments(orderId: string): Promise<ShipmentRow[]> {
  const rows = await getDb()
    .select()
    .from(orderShipment)
    .where(eq(orderShipment.orderId, orderId))
    .orderBy(asc(orderShipment.createdAt));
  return rows as ShipmentRow[];
}

export async function getShipment(id: string): Promise<ShipmentRow | null> {
  const [row] = await getDb()
    .select()
    .from(orderShipment)
    .where(eq(orderShipment.id, id))
    .limit(1);
  return (row as ShipmentRow | undefined) ?? null;
}

/**
 * Takes the order's one live-label slot before asking Envia; false when the
 * order already has a label (or one being made), so it's never bought twice.
 */
export async function claimShipment(row: {
  id: string;
  orderId: string;
  carrier: string;
  service: string;
  parcels: Parcel[];
  createdByUserId: string;
}): Promise<boolean> {
  try {
    await getDb()
      .insert(orderShipment)
      .values({ ...row, status: "creating" });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

export async function completeShipment(
  id: string,
  label: {
    trackingNumber: string;
    labelUrl: string;
    trackUrl: string | null;
    enviaShipmentId: number | null;
    costCentavos: number | null;
  },
): Promise<boolean> {
  const done = await getDb()
    .update(orderShipment)
    .set({ ...label, status: "created" })
    .where(and(eq(orderShipment.id, id), eq(orderShipment.status, "creating")))
    .returning({ id: orderShipment.id });
  return done.length > 0;
}

/** Gives the slot back when Envia refused (nothing was bought). */
export async function releaseShipment(id: string): Promise<void> {
  await getDb()
    .delete(orderShipment)
    .where(and(eq(orderShipment.id, id), eq(orderShipment.status, "creating")));
}

/**
 * Frees a slot stuck in "creating" (no answer from Envia), only once it's
 * older than `olderThan`: a label being bought right now is never dropped.
 */
export async function discardStuckShipment(
  id: string,
  olderThan: Date,
): Promise<boolean> {
  const gone = await getDb()
    .delete(orderShipment)
    .where(
      and(
        eq(orderShipment.id, id),
        eq(orderShipment.status, "creating"),
        lt(orderShipment.createdAt, olderThan),
      ),
    )
    .returning({ id: orderShipment.id });
  return gone.length > 0;
}

export async function markShipmentCanceled(
  id: string,
  refundedCentavos: number | null,
): Promise<void> {
  await getDb()
    .update(orderShipment)
    .set({ status: "canceled", canceledAt: new Date(), refundedCentavos })
    .where(and(eq(orderShipment.id, id), eq(orderShipment.status, "created")));
}

export async function getShipments(ids: string[]): Promise<ShipmentRow[]> {
  if (ids.length === 0) return [];
  const rows = await getDb()
    .select()
    .from(orderShipment)
    .where(inArray(orderShipment.id, ids));
  return rows as ShipmentRow[];
}

/** A label for the Recolecciones page, with its order. */
export interface PickupLabel {
  id: string;
  orderId: string;
  orderNumber: number;
  customer: string | null;
  address: ShippingAddress | null;
  carrier: string;
  trackingNumber: string;
  parcels: Parcel[];
  pickup: ShipmentRow["pickup"];
  createdAt: Date;
}

/**
 * Live labels of orders not yet delivered: those to be picked up (orders
 * not marked "Enviado", with no pickup or one whose day passed: the
 * carrier didn't come) and those booked from `today` (YYYY-MM-DD) on.
 */
export async function listPickupLabels(today: string): Promise<{
  waiting: PickupLabel[];
  booked: PickupLabel[];
}> {
  const rows = await getDb()
    .select({
      id: orderShipment.id,
      orderId: orderShipment.orderId,
      orderNumber: order.number,
      stage: order.stage,
      customer: order.name,
      address: order.shippingAddress,
      carrier: orderShipment.carrier,
      trackingNumber: orderShipment.trackingNumber,
      parcels: orderShipment.parcels,
      pickup: orderShipment.pickup,
      createdAt: orderShipment.createdAt,
    })
    .from(orderShipment)
    .innerJoin(order, eq(order.id, orderShipment.orderId))
    .where(
      and(
        eq(orderShipment.status, "created"),
        isNotNull(orderShipment.trackingNumber),
        inArray(order.stage, ["new", "in_production", "ready"]),
      ),
    )
    .orderBy(asc(orderShipment.createdAt));
  const labels = rows.map(({ stage, ...r }) => ({
    label: {
      ...r,
      trackingNumber: r.trackingNumber!,
      address: r.address ?? null,
      parcels: r.parcels as Parcel[],
    },
    sent: stage === "ready",
  }));
  return {
    waiting: labels
      .filter(
        ({ label, sent }) =>
          !sent && (!label.pickup || label.pickup.date < today),
      )
      .map(({ label }) => label),
    booked: labels
      .filter(({ label }) => label.pickup && label.pickup.date >= today)
      .map(({ label }) => label),
  };
}

/**
 * Books the same pickup on several labels: those without one, or whose
 * booked day is before `today` (missed, booked again).
 */
export async function setPickupFor(
  ids: string[],
  pickup: NonNullable<ShipmentRow["pickup"]>,
  today: string,
): Promise<void> {
  if (ids.length === 0) return;
  await getDb()
    .update(orderShipment)
    .set({ pickup })
    .where(
      and(
        inArray(orderShipment.id, ids),
        eq(orderShipment.status, "created"),
        or(
          isNull(orderShipment.pickup),
          sql`${orderShipment.pickup} ->> 'date' < ${today}`,
        ),
      ),
    );
}

/**
 * Where the customer tracks the guía they were given (page and "va en
 * camino" email); null for pickups, without a number, or when the labels
 * can't be read (the number still shows).
 */
export async function customerTrackingUrl(order: {
  id: string;
  fulfillment: string;
  trackingNumber: string | null;
  carrier: string | null;
}): Promise<string | null> {
  if (order.fulfillment !== "shipping" || !order.trackingNumber?.trim())
    return null;
  const labels = await listShipments(order.id).catch((error) => {
    console.error("shipping: could not read the order's labels:", error);
    return [];
  });
  return orderTrackingUrl(
    order.trackingNumber,
    order.carrier,
    labels,
    process.env.VERCEL_ENV === "production",
  );
}
