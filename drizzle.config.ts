import { defineConfig } from "drizzle-kit";

// drizzle-kit doesn't read .env.local the way Next.js does. Variables already
// in the environment (e.g. on CI) win over the file.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: rely on the environment.
}

// Commands that talk to the database. `generate` only diffs the schema
// against the migration files, so it works without credentials.
const CONNECTED_COMMANDS = ["migrate", "push", "pull", "studio"];
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url && process.argv.some((arg) => CONNECTED_COMMANDS.includes(arg))) {
  throw new Error(
    "DATABASE_URL_UNPOOLED is not set. Run `vercel env pull` to fetch it into .env.local.",
  );
}

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Migrations use the direct (unpooled) connection; the app uses the pooled one.
  dbCredentials: { url: url ?? "" },
});
