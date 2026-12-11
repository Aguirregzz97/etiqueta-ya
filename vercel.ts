import type { VercelConfig } from "@vercel/config/v1";

// Compiled to vercel.json by Vercel at deploy time.
export default {
  framework: "nextjs",
  // Migrate the production database only once the build has succeeded, and
  // before the deploy goes live. A no-op for preview deploys and when there
  // are no pending migrations.
  buildCommand: "pnpm build && pnpm db:migrate:deploy",
  // Production only. 09:00 UTC = 03:00 in Monterrey. Needs CRON_SECRET.
  crons: [
    { path: "/api/cron/design-cleanup", schedule: "0 9 * * *" },
    // Last month's factura global (a no-op once it exists).
    { path: "/api/cron/global-invoice", schedule: "0 10 * * *" },
  ],
} satisfies VercelConfig;
