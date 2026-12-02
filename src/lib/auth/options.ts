// The whole Better Auth configuration. Deliberately not server-only so the
// Better Auth CLI (scripts/auth-cli.config.ts) can load it; the app reaches
// it only through src/lib/auth/server.ts.

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { DEFAULT_ROLE } from "./roles";

type DrizzleDb = Parameters<typeof drizzleAdapter>[0];

export function createAuth(db: DrizzleDb, schema?: Record<string, unknown>) {
  return betterAuth({
    // Neon's HTTP driver has no interactive transactions.
    database: drizzleAdapter(db, {
      provider: "pg",
      schema,
      transaction: false,
    }),
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        // Let people with several Google accounts pick one.
        prompt: "select_account",
      },
    },
    // Encrypt the stored Google access/refresh/id tokens.
    account: { encryptOAuthTokens: true },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: DEFAULT_ROLE,
          input: false,
        },
      },
    },
    // Signed session cookie: most requests skip the database lookup.
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    // Lets server actions set auth cookies; must be the last plugin.
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
