import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { order } from "./order-schema";

/**
 * A signed-in customer's datos de facturación (/cuenta): every order they
 * pay afterwards is invoiced to them on delivery. The constancia itself is
 * never stored, only what it says.
 */
export const billingProfile = pgTable("billing_profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  rfc: text("rfc").notNull(),
  legalName: text("legal_name").notNull(),
  zip: text("zip").notNull(),
  taxSystem: text("tax_system").notNull(),
  cfdiUse: text("cfdi_use").notNull(),
  /** Where invoices go; empty = the order's email. */
  email: text("email").notNull().default(""),
  /** The customer in Facturapi (checked against the SAT when saved). */
  facturapiCustomerId: text("facturapi_customer_id"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * A CFDI stamped through Facturapi: one order's invoice ("order"), or the
 * month's factura global to público en general ("global", its orders in
 * `invoice_order`). The row is claimed ("creating") before Facturapi is
 * asked; its id is Facturapi's idempotency key and external id, so a lost
 * answer is found again and never stamped twice.
 */
export const invoice = pgTable(
  "invoice",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    orderId: text("order_id").references(() => order.id, {
      onDelete: "cascade",
    }),
    /** "2026-11": the global's month; an order's delivery month. */
    month: text("month").notNull(),
    /** creating | valid | failed | canceled. */
    status: text("status").notNull(),
    facturapiId: text("facturapi_id"),
    /** Folio fiscal. */
    uuid: text("uuid"),
    series: text("series"),
    folioNumber: integer("folio_number"),
    totalCentavos: integer("total_centavos"),
    /** Why Facturapi refused (status failed). */
    error: text("error"),
    /** The SAT's cancellation answer (accepted, pending…). */
    cancellationStatus: text("cancellation_status"),
    emailedAt: timestamp("emailed_at"),
    emailError: text("email_error"),
    /** Null when the system made it (delivery, the monthly job). */
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    canceledAt: timestamp("canceled_at"),
  },
  (table) => [
    index("invoice_order_id_idx").on(table.orderId),
    index("invoice_month_idx").on(table.month),
    // One live invoice per order, and one live global per month.
    uniqueIndex("invoice_one_live_per_order")
      .on(table.orderId)
      .where(
        sql`${table.kind} = 'order' and ${table.status} in ('creating', 'valid')`,
      ),
    uniqueIndex("invoice_one_live_global")
      .on(table.month)
      .where(
        sql`${table.kind} = 'global' and ${table.status} in ('creating', 'valid')`,
      ),
    check("invoice_kind_valid", sql`${table.kind} in ('order', 'global')`),
    check(
      "invoice_status_valid",
      sql`${table.status} in ('creating', 'valid', 'failed', 'canceled')`,
    ),
  ],
);

/** The orders a factura global covers. */
export const invoiceOrder = pgTable(
  "invoice_order",
  {
    invoiceId: text("invoice_id")
      .notNull()
      .references(() => invoice.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.invoiceId, table.orderId] }),
    index("invoice_order_order_id_idx").on(table.orderId),
  ],
);
