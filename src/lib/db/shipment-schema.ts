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
