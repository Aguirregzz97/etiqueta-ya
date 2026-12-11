import {
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { order } from "./order-schema";

/**
 * A saved correction of a laser line's print sheet (move right/down, bleed),
 * made by staff when a printer doesn't land on the sheet. Versions are
 * numbered per line (Ajuste 1, 2…) and never changed, so any earlier sheet
 * can be downloaded again; version 0 is the original, not stored.
 */
export const printAdjustment = pgTable(
  "print_adjustment",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    /** The order line's position. */
    position: integer("position").notNull(),
    version: integer("version").notNull(),
    offsetXMm: doublePrecision("offset_x_mm").notNull(),
    offsetYMm: doublePrecision("offset_y_mm").notNull(),
    bleedMm: doublePrecision("bleed_mm").notNull(),
    note: text("note"),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("print_adjustment_line_version").on(
      table.orderId,
      table.position,
      table.version,
    ),
  ],
);
