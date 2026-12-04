import { sql } from "drizzle-orm";
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/**
 * Admin settings, append-only: the newest row is in use. `base_version` is
 * the version the editor started from (0 for the first save); being unique,
 * two saves from the same starting point can't both land.
 */
export const settingsVersion = pgTable("settings_version", {
  id: serial("id").primaryKey(),
  data: jsonb("data").notNull(),
  baseVersion: integer("base_version").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  createdBy: text("created_by").references(() => user.id, {
    onDelete: "set null",
  }),
  restoredFrom: integer("restored_from"),
});
