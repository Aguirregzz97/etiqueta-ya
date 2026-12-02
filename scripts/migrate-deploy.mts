// Runs after `next build` on Vercel (see vercel.ts), before the deploy goes
// live. Applies pending Drizzle migrations to the production database, only
// for production deploys: preview builds share the staging branch, which is
// migrated by hand with `pnpm db:migrate`. A failed migration exits non-zero,
// which fails the deploy and keeps the previous version live, so a migration
// that partly applied must still work with that previous code.

import { spawnSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") {
  console.log(
    `db:migrate:deploy: skipped (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}).`,
  );
  process.exit(0);
}

console.log("db:migrate:deploy: applying migrations to production…");
const result = spawnSync("drizzle-kit", ["migrate"], { stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
