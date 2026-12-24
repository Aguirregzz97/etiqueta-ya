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
      onDelete: "set null",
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
    /**
     * "trim": a PDF/AI uploaded since the TrimBox rule, read (preview and
     * print files) as its TrimBox; null: the whole crop box, as before
     * (src/lib/design-file/pdf-box.ts).
     */
    pdfBox: text("pdf_box"),
    /** Set once the browser's upload has finished. */
    uploadedAt: timestamp("uploaded_at"),
    /**
     * When its owner last loaded it or its thumbnail (the cart, editing a
     * line), at most once a day. The cleanup counts its 30 days from here.
     */
    lastUsedAt: timestamp("last_used_at"),
    /**
     * A keyed hash of the uploader's IP address (never the address itself),
     * for the hourly upload limit (`rate-limit.ts`); null when unknown
     * (local development) and on rows from before the limit.
     */
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("design_file_owner_user_id_idx").on(table.ownerUserId),
    index("design_file_owner_guest_id_idx").on(table.ownerGuestId),
    index("design_file_ip_hash_created_at_idx").on(
      table.ipHash,
      table.createdAt,
    ),
    // A deleted user's files stay (ordered ones are still needed by staff),
    // ownerless. A file never has two owners.
    check(
      "design_file_not_two_owners",
      sql`not (${table.ownerUserId} is not null and ${table.ownerGuestId} is not null)`,
    ),
  ],
);
