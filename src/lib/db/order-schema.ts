import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { designFile } from "./design-file-schema";
import type { OrderShipping, ShippingOffer } from "@/lib/shipping/choices";
import type { ShippingAddress } from "@/lib/shipping/delivery";
import type { LaserPrintSpec, PrintSpec } from "@/lib/print/print-spec";
import type { OrderBilling } from "@/lib/invoicing/billing";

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
    /** pickup or shipping (src/lib/shipping/delivery.ts). */
    fulfillment: text("fulfillment").default("pickup").notNull(),
    /** Shipping charged, centavos, IVA included (0 for pickup). */
    shippingCentavos: integer("shipping_centavos").default(0).notNull(),
    /** The postal code the shipping price was quoted for. */
    shippingPostalCode: text("shipping_postal_code"),
    /**
     * The shipping choice charged: speed, the carrier quote behind it (or
     * the flat price) and the boxes it was quoted for. Null for pickup and
     * orders from before live quotes.
     */
    shippingQuote: jsonb("shipping_quote").$type<OrderShipping>(),
    /** What was offered to Stripe while paying (src/lib/shipping/choices.ts). */
    shippingOffers: jsonb("shipping_offers").$type<ShippingOffer[]>(),
    /**
     * Paid, but the shipping charged doesn't match a quote for the address
     * (staff warning; the order is still paid). Null when it matched.
     */
    shippingIssue: text("shipping_issue"),
    /** The address Stripe collected. */
    shippingAddress: jsonb("shipping_address").$type<ShippingAddress>(),
    /** Set when a shipping order is marked "Enviado". */
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    /**
     * Datos de facturación for this order's invoice (from the customer's
     * profile at checkout, or asked for on the order page); null: it goes
     * in the month's factura global.
     */
    billing: jsonb("billing").$type<OrderBilling>(),
    /** Work stage once paid (src/lib/orders/stages.ts). */
    stage: text("stage").default("new").notNull(),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    /** The shop email was sent. */
    notifiedAt: timestamp("notified_at"),
    /**
     * When a verified Stripe webhook for this order last arrived. The order
     * page can also confirm a payment, so a paid order without it means the
     * webhook isn't reaching us.
     */
    stripeWebhookAt: timestamp("stripe_webhook_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    paidAt: timestamp("paid_at"),
  },
  (table) => [
    index("order_owner_user_id_idx").on(table.ownerUserId),
    index("order_owner_guest_id_idx").on(table.ownerGuestId),
    index("order_status_idx").on(table.status),
    index("order_stage_idx").on(table.stage),
    check(
      "order_fulfillment_valid",
      sql`${table.fulfillment} in ('pickup', 'shipping')`,
    ),
    check(
      "order_stage_valid",
      sql`${table.stage} in ('new', 'in_production', 'ready', 'delivered', 'refunded')`,
    ),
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
    /** Custom labels: the sheet settings the line was priced with. */
    printSpec: jsonb("print_spec").$type<PrintSpec | LaserPrintSpec>(),
    /**
     * The job charge this line paid, centavos before IVA (0 = waived from
     * the threshold); null for catalog lines and lines from before it was
     * recorded.
     */
    fixedCentavos: integer("fixed_centavos"),
  },
  (table) => [
    index("order_line_order_id_idx").on(table.orderId),
    index("order_line_design_file_id_idx").on(table.designFileId),
  ],
);

/** One stage change of a paid order, and whether its customer email went out. */
export const orderEvent = pgTable(
  "order_event",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    /** The stage the order moved to. */
    stage: text("stage").notNull(),
    /** The stage it left (null for the paid event). */
    fromStage: text("from_stage"),
    /** Null when the system wrote it (payment). */
    byUserId: text("by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    emailSentAt: timestamp("email_sent_at"),
    /** Short error message only. */
    emailError: text("email_error"),
    /** "estafeta" when Envia's tracking moved it; null for staff. */
    source: text("source"),
    /** Why staff moved it by hand (an order Estafeta tracks). */
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("order_event_order_id_idx").on(table.orderId),
    // At most one paid event per order, so webhook retries can't add more.
    uniqueIndex("order_event_one_paid_idx")
      .on(table.orderId)
      .where(sql`${table.kind} = 'paid'`),
    check(
      "order_event_kind_valid",
      sql`${table.kind} in ('paid', 'advance', 'undo', 'refund')`,
    ),
    check(
      "order_event_stage_valid",
      sql`${table.stage} in ('new', 'in_production', 'ready', 'delivered', 'refunded')`,
    ),
  ],
);
