// Entry point for the Better Auth CLI only:
//   npx -y auth@1.7.25 generate --config scripts/auth-cli.config.ts \
//     --output src/lib/db/auth-schema.ts --yes
// The app uses src/lib/auth/server.ts instead.

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { createAuth } from "../src/lib/auth/options";

export const auth = createAuth(
  drizzle({
    client: neon(process.env.DATABASE_URL ?? "postgres://cli@localhost/cli"),
  }),
);
