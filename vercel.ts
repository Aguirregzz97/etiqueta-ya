import type { VercelConfig } from "@vercel/config/v1";

// Compiled to vercel.json by Vercel at deploy time.
export default {
  framework: "nextjs",
  // Migrate the production database only once the build has succeeded, and
  // before the deploy goes live. A no-op for preview deploys and when there
  // are no pending migrations.
  buildCommand: "pnpm build && pnpm db:migrate:deploy",
} satisfies VercelConfig;
