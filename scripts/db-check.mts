// Connection check: `pnpm db:check`. Runs one query through the same driver
// the app uses (src/lib/db) and prints the server version and latency.
// Standalone because src/lib/db is marked server-only (Next.js only).

import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✗ DATABASE_URL is not set. Run `vercel env pull` first.");
  process.exit(1);
}

const db = drizzle({ client: neon(url) });
const started = performance.now();
try {
  const [row] = await db
    .execute<{ version: string; database: string }>(
      sql`select version() as version, current_database() as database`,
    )
    .then((result) => result.rows);
  const ms = Math.round(performance.now() - started);
  console.log(`✓ Connected to "${row.database}" in ${ms} ms`);
  console.log(`  ${row.version.split(",")[0]}`);
} catch (error) {
  console.error("✗ Could not connect:", (error as Error).message);
  process.exit(1);
}
