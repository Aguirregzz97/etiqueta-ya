import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/** One uploaded artwork file (any product) and who owns it. */
export const designFile = pgTable(
  "design_file",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    ownerGuestId: text("owner_guest_id"),
    /** designs/<id>.<ext> in the private Blob store. */
    pathname: text("pathname").notNull().unique(),
    fileName: text("file_name").notNull(),
    format: text("format").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    widthPx: integer("width_px"),
    heightPx: integer("height_px"),
    /** Artwork-only preview data URL (≤ MAX_THUMBNAIL_CHARS). */
    thumbnail: text("thumbnail"),
    /** Set once the browser's upload has finished. */
    uploadedAt: timestamp("uploaded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("design_file_owner_user_id_idx").on(table.ownerUserId),
    index("design_file_owner_guest_id_idx").on(table.ownerGuestId),
    check(
      "design_file_one_owner",
      sql`(${table.ownerUserId} is null) <> (${table.ownerGuestId} is null)`,
    ),
  ],
);
