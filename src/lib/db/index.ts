import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Run `vercel env pull` to fetch it into .env.local.",
    );
  }
  // Neon's HTTP driver: one fetch per query, no connection pool to manage,
  // which suits short-lived serverless functions.
  return drizzle({ client: neon(url), schema });
}

let db: ReturnType<typeof createDb> | undefined;

/**
 * The shared Drizzle client. Created on first use so pages that never touch
 * the database still build without DATABASE_URL (e.g. in CI).
 */
export function getDb() {
  db ??= createDb();
  return db;
}
