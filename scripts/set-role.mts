// pnpm auth:set-role <email> <customer|staff|owner>
// Changes a user's role in the database DATABASE_URL points at (staging when
// run locally). The user must have signed in once.

import { neon } from "@neondatabase/serverless";
import { ROLES, isRole } from "../src/lib/auth/roles.ts";

const [email, role] = process.argv.slice(2);
if (!email || !isRole(role)) {
  console.error(`Usage: pnpm auth:set-role <email> <${ROLES.join("|")}>`);
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✗ DATABASE_URL is not set. Run `vercel env pull` first.");
  process.exit(1);
}

const sql = neon(url);
const rows = await sql`
  update "user" set role = ${role}, updated_at = now()
  where lower(email) = lower(${email})
  returning email, role`;

if (rows.length === 0) {
  console.error(`✗ No user with email ${email}. Sign in once first.`);
  process.exit(1);
}
console.log(`✓ ${rows[0].email} is now ${rows[0].role}`);
