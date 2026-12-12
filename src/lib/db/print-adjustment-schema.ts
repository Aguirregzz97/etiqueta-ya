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
 * A saved correction of a line's print file, made by staff. Laser sheets:
 * move right/down and bleed, when a printer doesn't land on the sheet.
 * Digital planillas: the space between labels (`gap_mm`, set only on them)
 * and the bleed; offsets stay 0. Versions are numbered per line (Ajuste 1,
 * 2…) and never changed, so any earlier file can be downloaded again;
 * version 0 is the original, not stored.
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
    /** Digital planillas only: the space between labels. */
    gapMm: doublePrecision("gap_mm"),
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
