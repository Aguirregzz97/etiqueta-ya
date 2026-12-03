import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import type { BrowserContext } from "@playwright/test";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI has no .env.local; DB-backed specs skip.
}

export const hasDb = Boolean(
  process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET,
);

function sql() {
  return neon(process.env.DATABASE_URL!);
}

export async function signInAs(
  context: BrowserContext,
  role: "customer" | "staff",
): Promise<{ userId: string }> {
  const db = sql();
  const userId = randomUUID();
  const token = randomBytes(24).toString("base64url");
  await db`insert into "user" (id, name, email, role) values (${userId}, ${`E2E ${role}`}, ${`${userId}@example.com`}, ${role})`;
  await db`insert into session (id, token, user_id, expires_at, updated_at) values (${randomUUID()}, ${token}, ${userId}, now() + interval '1 hour', now())`;
  const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update(token)
    .digest("base64");
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: encodeURIComponent(`${token}.${signature}`),
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  return { userId };
}

/** A paid guest order with one line; the customer email is Resend's test inbox. */
export async function seedPaidOrder(): Promise<{
  orderId: string;
  number: number;
  guestId: string;
}> {
  const db = sql();
  const orderId = randomUUID();
  const guestId = randomUUID();
  const [row] = await db`
    insert into "order" (id, status, owner_guest_id, email, name, phone, total_centavos, paid_at, notified_at)
    values (${orderId}, 'paid', ${guestId}, 'delivered@resend.dev', 'Cliente E2E', '+528112345678', 61700, now(), now())
    returning number`;
  await db`
    insert into order_line (id, order_id, position, cart_line_id, kind, config, title, details, quantity, unit_centavos)
    values (${randomUUID()}, ${orderId}, 0, ${randomUUID()}, 'digital-label', '{}'::jsonb, 'Etiquetas personalizadas', '["Satín brillante"]'::jsonb, 1, 61700)`;
  return { orderId, number: row.number as number, guestId };
}

export async function cleanup(ids: { userIds: string[]; orderIds: string[] }) {
  const db = sql();
  for (const id of ids.orderIds) await db`delete from "order" where id = ${id}`;
  for (const id of ids.userIds) await db`delete from "user" where id = ${id}`;
}
