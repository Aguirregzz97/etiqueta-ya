import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { order } from "./order-schema";

/**
 * A shipping label (guía) bought through Envia for an order. One active
 * label per order ("creating" while Envia answers, then "created"); a
 * canceled one stays as history and a new one can be made.
 */
export const orderShipment = pgTable(
  "order_shipment",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    /** creating | created | canceled (src/lib/shipping/label.ts). */
    status: text("status").notNull(),
    carrier: text("carrier").notNull(),
    service: text("service").notNull(),
    /** Set once Envia created it. */
    trackingNumber: text("tracking_number"),
    labelUrl: text("label_url"),
    trackUrl: text("track_url"),
    enviaShipmentId: integer("envia_shipment_id"),
    /** What Envia charged, centavos (IVA included). */
    costCentavos: integer("cost_centavos"),
    /** The boxes sent ({ box, lengthCm, widthCm, heightCm, weightKg }[]). */
    parcels: jsonb("parcels").notNull(),
    /** Scheduled pickup: { date, timeFrom, timeTo, confirmation }. */
    pickup: jsonb("pickup").$type<{
      date: string;
      timeFrom: number;
      timeTo: number;
      confirmation: string | null;
    }>(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    canceledAt: timestamp("canceled_at"),
    /** Envia's refund on cancel, centavos. */
    refundedCentavos: integer("refunded_centavos"),
  },
  (table) => [
    index("order_shipment_order_id_idx").on(table.orderId),
    // Never two live labels for one order (a double click can't buy two).
    uniqueIndex("order_shipment_one_active")
      .on(table.orderId)
      .where(sql`${table.status} <> 'canceled'`),
  ],
);

/**
 * One tracking event of a label, from Envia's webhook or a sync: its id is
 * the webhook's X-Webhook-Id and timestamp (or "sync-…", "sim-…"), so a
 * repeated delivery is dropped by the primary key.
 */
export const shipmentEvent = pgTable(
  "shipment_event",
  {
    id: text("id").primaryKey(),
    shipmentId: text("shipment_id")
      .notNull()
      .references(() => orderShipment.id, { onDelete: "cascade" }),
    /** Envia's status name ("Picked Up", "Delivered"…). */
    status: text("status").notNull(),
    description: text("description"),
    location: text("location"),
    /** When it happened (Envia's time), or when it arrived. */
    at: timestamp("at").notNull(),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
    /**
     * When its effect on the order was applied (set in the same statement
     * as the move): a repeat of an applied scan is skipped, one that never
     * got applied (a failure in between) is tried again.
     */
    processedAt: timestamp("processed_at"),
  },
  (table) => [index("shipment_event_shipment_id_idx").on(table.shipmentId)],
);
