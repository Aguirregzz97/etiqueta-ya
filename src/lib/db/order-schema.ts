import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { designFile } from "./design-file-schema";

/** One checkout. Prices are frozen on its lines; Stripe only moves the money. */
export const order = pgTable(
  "order",
  {
    id: text("id").primaryKey(),
    /** Shown as EY-<number>. */
    number: integer("number")
      .generatedAlwaysAsIdentity({ startWith: 1001 })
      .notNull()
      .unique(),
    status: text("status").notNull(),
    ownerUserId: text("owner_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ownerGuestId: text("owner_guest_id"),
    email: text("email"),
    name: text("name"),
    phone: text("phone"),
    /** IVA included. */
    totalCentavos: integer("total_centavos").notNull(),
    currency: text("currency").default("mxn").notNull(),
    fulfillment: text("fulfillment").default("pickup").notNull(),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    /** The shop email was sent. */
    notifiedAt: timestamp("notified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    paidAt: timestamp("paid_at"),
  },
  (table) => [
    index("order_owner_user_id_idx").on(table.ownerUserId),
    index("order_owner_guest_id_idx").on(table.ownerGuestId),
    index("order_status_idx").on(table.status),
    check(
      "order_status_valid",
      sql`${table.status} in ('pending', 'awaiting_payment', 'paid', 'canceled')`,
    ),
    // The user FK may become null when an account is deleted.
    check(
      "order_not_two_owners",
      sql`not (${table.ownerUserId} is not null and ${table.ownerGuestId} is not null)`,
    ),
  ],
);

export const orderLine = pgTable(
  "order_line",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** The cart item it came from (removed from the cart once paid). */
    cartLineId: text("cart_line_id").notNull(),
    kind: text("kind").notNull(),
    config: jsonb("config").notNull(),
    title: text("title").notNull(),
    details: jsonb("details").$type<string[]>().notNull(),
    quantity: integer("quantity").notNull(),
    unitCentavos: integer("unit_centavos").notNull(),
    designFileId: text("design_file_id").references(() => designFile.id),
  },
  (table) => [
    index("order_line_order_id_idx").on(table.orderId),
    index("order_line_design_file_id_idx").on(table.designFileId),
  ],
);
