import "server-only";
// Estafeta's scans in the database (from Envia's webhook or a sync) and
// what they do to the order: each scan is stored once, and the order moves
// forward through the same guarded stage change as staff's buttons, as
// "por Estafeta".
import { createHash } from "node:crypto";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orderShipment, shipmentEvent } from "@/lib/db/schema";
import { moveStage } from "@/lib/orders/events";
import { getOrder } from "@/lib/orders/server";
import type { Stage } from "@/lib/orders/stages";
import { EnviaError, trackShipment } from "./envia";
import { listShipments, type ShipmentRow } from "./shipments";
import {
  enviaTime,
  isCustomerScan,
  trackingEffect,
  trackingTarget,
} from "./tracking";

export interface Scan {
  id: string;
  shipmentId: string;
  status: string;
  description: string | null;
  location: string | null;
  at: Date;
}

/** The order's label Envia is talking about: by its shipment id, else its number. */
export async function findShipment(
  enviaShipmentId: number | null,
  trackingNumber: string | null,
): Promise<ShipmentRow | null> {
  const db = getDb();
  if (enviaShipmentId !== null && Number.isSafeInteger(enviaShipmentId)) {
    const [row] = await db
      .select()
      .from(orderShipment)
      .where(eq(orderShipment.enviaShipmentId, enviaShipmentId))
      .orderBy(desc(orderShipment.createdAt))
      .limit(1);
    if (row) return row as ShipmentRow;
  }
  const number = trackingNumber?.trim();
  if (!number) return null;
  const [row] = await db
    .select()
    .from(orderShipment)
    .where(eq(orderShipment.trackingNumber, number))
    .orderBy(desc(orderShipment.createdAt))
    .limit(1);
  return (row as ShipmentRow | undefined) ?? null;
}

/**
 * The stored id: Envia's or ours as is, or a hash when it's too long, so
 * every lookup and mark uses the same value.
 */
export function scanKey(id: string): string {
  return id.length <= 200
    ? id
    : `h-${createHash("sha256").update(id).digest("hex")}`;
}

/**
 * Stores a scan (or finds it again): "new", "pending" when it's stored but
 * its effect was never applied (a failure in between: apply it now), or
 * "done" (a repeat: nothing to do).
 */
export async function recordScan(
  scan: Scan,
): Promise<"new" | "pending" | "done"> {
  const id = scanKey(scan.id);
  const rows = await getDb()
    .insert(shipmentEvent)
    .values({
      id,
      shipmentId: scan.shipmentId,
      status: scan.status.slice(0, 80),
      description: scan.description?.slice(0, 300) || null,
      location: scan.location?.slice(0, 160) || null,
      at: scan.at,
    })
    .onConflictDoNothing()
    .returning({ id: shipmentEvent.id });
  if (rows.length > 0) return "new";
  const [found] = await getDb()
    .select({ processedAt: shipmentEvent.processedAt })
    .from(shipmentEvent)
    .where(eq(shipmentEvent.id, id))
    .limit(1);
  return found?.processedAt ? "done" : "pending";
}

/** A scan that moved nothing is applied all the same (never retried). */
async function markApplied(scanId: string): Promise<void> {
  await getDb()
    .update(shipmentEvent)
    .set({ processedAt: new Date() })
    .where(
      and(eq(shipmentEvent.id, scanId), isNull(shipmentEvent.processedAt)),
    );
}

/**
 * Whether this status was already applied for the label, from any source
 * (webhook, sync, simulation): a status acts once, so a repeat never moves
 * an order staff moved back.
 */
async function statusApplied(
  shipmentId: string,
  status: string,
  exceptId: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: shipmentEvent.id })
    .from(shipmentEvent)
    .where(
      and(
        eq(shipmentEvent.shipmentId, shipmentId),
        sql`lower(${shipmentEvent.status}) = lower(${status})`,
        isNotNull(shipmentEvent.processedAt),
        ne(shipmentEvent.id, exceptId),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Applies a stored scan: moves the label's order where its Envia status
 * takes it, if anywhere (`trackingTarget`), marking the scan applied in
 * the same statement; a scan that moves nothing is marked applied too.
 * Only the order's live label counts, and a status acts once per label.
 * If staff move the order at the same moment, it looks again; still
 * changing, the scan stays unapplied and this throws (the webhook answers
 * 500, so Envia retries). Returns the event to
 * email about, or null when nothing moved. Call it for "new" or "pending"
 * scans only.
 */
export async function applyScan(
  shipment: ShipmentRow,
  status: string,
  scanIdRaw: string,
): Promise<{ eventId: string; orderId: string; to: Stage } | null> {
  const scanId = scanKey(scanIdRaw);
  if (await statusApplied(shipment.id, status, scanId)) {
    await markApplied(scanId);
    return null;
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await moveFor(shipment, status, scanId);
    if (result === "stale") continue;
    if (result === "none") await markApplied(scanId);
    else return result;
    return null;
  }
  // Still changing: unapplied, and an error so Envia's webhook retries.
  throw new Error("tracking: the order kept changing; scan left to retry");
}

async function moveFor(
  shipment: ShipmentRow,
  status: string,
  scanId: string,
): Promise<{ eventId: string; orderId: string; to: Stage } | "none" | "stale"> {
  if (shipment.status !== "created") return "none";
  const order = await getOrder(shipment.orderId);
  if (!order || order.status !== "paid" || order.fulfillment !== "shipping")
    return "none";
  const to = trackingTarget(order.stage, trackingEffect(status));
  if (!to) return "none";
  const eventId = await moveStage({
    orderId: order.id,
    from: order.stage,
    to,
    kind: "advance",
    byUserId: null,
    source: "estafeta",
    scanId,
    shipment: {
      carrier: order.shippingQuote?.carrierName || carrierName(shipment),
      trackingNumber: shipment.trackingNumber ?? undefined,
    },
  });
  // The stage changed under us (staff, at the same moment): look again.
  return eventId ? { eventId, orderId: order.id, to } : "stale";
}

const carrierName = (s: ShipmentRow) =>
  s.carrier.charAt(0).toUpperCase() + s.carrier.slice(1);

/**
 * The carrier's scans of an order's live label a customer sees, newest
 * first (the order page): only the package moving (`isCustomerScan`), at
 * most `limit`; empty without a label.
 */
export async function orderScans(orderId: string, limit = 6): Promise<Scan[]> {
  const live = (await listShipments(orderId)).find(
    (s) => s.status === "created",
  );
  if (!live) return [];
  const rows = await getDb()
    .select()
    .from(shipmentEvent)
    .where(eq(shipmentEvent.shipmentId, live.id))
    .orderBy(desc(shipmentEvent.at), desc(shipmentEvent.receivedAt))
    // A label gets a few dozen scans at most: filter after reading.
    .limit(100);
  return rows.filter((r) => isCustomerScan(r.status)).slice(0, limit);
}

/** Each label's newest scan, for the order page and the board. */
export async function latestScans(
  shipmentIds: string[],
): Promise<Map<string, Scan>> {
  if (shipmentIds.length === 0) return new Map();
  const rows = await getDb()
    .selectDistinctOn([shipmentEvent.shipmentId])
    .from(shipmentEvent)
    .where(inArray(shipmentEvent.shipmentId, shipmentIds))
    .orderBy(
      shipmentEvent.shipmentId,
      desc(shipmentEvent.at),
      desc(shipmentEvent.receivedAt),
    );
  return new Map(rows.map((r) => [r.shipmentId, r]));
}

/**
 * "Sincronizar con Estafeta": asks Envia for the label's status and scans,
 * stores what's new, and applies the current status like a webhook would.
 */
export async function syncShipment(shipment: ShipmentRow): Promise<{
  status: string;
  moved: { eventId: string; orderId: string; to: Stage } | null;
}> {
  if (!shipment.trackingNumber) throw new Error("label without a number");
  const tracking = await trackShipment(shipment.trackingNumber);
  if (!tracking?.status?.trim())
    throw new EnviaError("Envia aún no tiene información de esta guía.");
  let newest = 0;
  for (const e of tracking.eventHistory ?? []) {
    const at = enviaTime(e.date);
    if (!at || !e.event) continue;
    newest = Math.max(newest, at.getTime());
    // The carrier's own wording: shown, never applied (never marked
    // applied either, so it can't count as Envia's status).
    await recordScan({
      id: `sync-${shipment.id}-${at.getTime()}-${e.event}`,
      shipmentId: shipment.id,
      status: e.event,
      description: e.description || null,
      location: e.location || null,
      at,
    });
  }
  // Envia's status, dated just after the newest scan (or when it says it
  // shipped or arrived), so it stays the latest one shown and warned on.
  const statusAt = Math.max(
    newest + 1,
    enviaTime(tracking.deliveredAt)?.getTime() ?? 0,
    enviaTime(tracking.shippedAt)?.getTime() ?? 0,
  );
  const id = `sync-${shipment.id}-status-${tracking.status}`;
  const state = await recordScan({
    id,
    shipmentId: shipment.id,
    status: tracking.status,
    description: null,
    location: null,
    at: statusAt > 1 ? new Date(statusAt) : new Date(),
  });
  return {
    status: tracking.status,
    // Already applied (this sync id, or the status from any source):
    // never again, so a sync doesn't undo staff moving the order back.
    moved:
      state === "done" ? null : await applyScan(shipment, tracking.status, id),
  };
}
