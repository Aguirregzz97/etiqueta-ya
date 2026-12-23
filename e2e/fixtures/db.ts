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
  role: "customer" | "staff" | "owner",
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

/**
 * A paid order with one line, a guest's unless `ownerUserId` is given; the
 * customer email is e2e@example.com, a reserved test address that
 * `sendEmail` never passes to Resend outside production.
 */
export async function seedPaidOrder(
  opts: {
    ownerUserId?: string;
    guestId?: string;
    line?: { kind: string; config: unknown; title: string };
    /** When it was paid (default: now). */
    paidAt?: Date;
    /** A shipping order ($150 shipping) to this CP, with Stripe's address. */
    shipping?: { postalCode: string };
    /** The line's quantity (default 1). */
    quantity?: number;
  } = {},
): Promise<{
  orderId: string;
  number: number;
  guestId: string;
}> {
  const db = sql();
  const orderId = randomUUID();
  const { ownerUserId } = opts;
  const guestId = opts.guestId ?? randomUUID();
  const ownerGuestId = ownerUserId ? null : guestId;
  const line = opts.line ?? {
    kind: "digital-label",
    config: {},
    title: "Etiquetas personalizadas",
  };
  const [row] = await db`
    insert into "order" (id, status, owner_user_id, owner_guest_id, email, name, phone, total_centavos, paid_at, notified_at, fulfillment, shipping_centavos, shipping_postal_code, shipping_address, shipping_quote)
    values (${orderId}, 'paid', ${ownerUserId ?? null}, ${ownerGuestId}, 'e2e@example.com', 'Cliente E2E', '+528112345678', ${opts.shipping ? 76700 : 61700}, coalesce(${opts.paidAt ?? null}::timestamp, now()), now(),
      ${opts.shipping ? "shipping" : "pickup"}, ${opts.shipping ? 15000 : 0}, ${opts.shipping?.postalCode ?? null},
      ${
        opts.shipping
          ? JSON.stringify({
              name: "Cliente E2E",
              line1: "Av. Constitución 100",
              line2: "Col. Centro",
              city: "Monterrey",
              state: "NL",
              postalCode: opts.shipping.postalCode,
              country: "MX",
            })
          : null
      }::jsonb,
      ${
        opts.shipping
          ? JSON.stringify({
              source: "envia",
              speed: "standard",
              mxn: 150,
              days: 3,
              carrier: "estafeta",
              carrierName: "Estafeta",
              service: "ground",
              serviceName: "Estafeta Terrestre",
              quoteMxn: 120,
              extraMxn: 30,
              parcels: [
                {
                  box: "tabloid",
                  lengthCm: 46,
                  widthCm: 31,
                  heightCm: 10,
                  weightKg: 1.3,
                },
              ],
            })
          : null
      }::jsonb)
    returning number`;
  await db`
    insert into order_line (id, order_id, position, cart_line_id, kind, config, title, details, quantity, unit_centavos)
    values (${randomUUID()}, ${orderId}, 0, ${randomUUID()}, ${line.kind}, ${JSON.stringify(line.config)}::jsonb, ${line.title}, '["Satín brillante"]'::jsonb, ${opts.quantity ?? 1}, 61700)`;
  return { orderId, number: row.number as number, guestId };
}

export async function cleanup(ids: {
  userIds: string[];
  orderIds: string[];
  designFileIds?: string[];
}) {
  const db = sql();
  for (const id of ids.orderIds) await db`delete from "order" where id = ${id}`;
  // After the orders: their lines reference the files.
  for (const id of ids.designFileIds ?? [])
    await db`delete from design_file where id = ${id}`;
  for (const id of ids.userIds) await db`delete from "user" where id = ${id}`;
}

/**
 * Gives a seeded order's line a design_file row with this thumbnail (no
 * Blob upload); returns the file's id for cleanup.
 */
export async function attachDesignFile(
  orderId: string,
  position: number,
  thumbnail: string,
): Promise<string> {
  const db = sql();
  const id = randomUUID();
  await db`insert into design_file (id, pathname, file_name, format, size_bytes, thumbnail, uploaded_at)
    values (${id}, ${`designs/${id}.png`}, 'logo.png', 'png', 100, ${thumbnail}, now())`;
  await db`update order_line set design_file_id = ${id} where order_id = ${orderId} and position = ${position}`;
  return id;
}

/** Highest settings version id, or 0 when there are none. */
export async function maxSettingsVersionId(): Promise<number> {
  const rows =
    await sql()`select coalesce(max(id), 0) as id from settings_version`;
  return Number(rows[0].id);
}

/** Deletes every settings version newer than `id` (a maxSettingsVersionId snapshot). */
export async function deleteSettingsVersionsAfter(id: number) {
  await sql()`delete from settings_version where id > ${id}`;
}

/** A label already bought for an order (no Envia call). */
export async function seedShipment(
  orderId: string,
  opts: {
    trackingNumber?: string;
    pickup?: {
      date: string;
      timeFrom: number;
      timeTo: number;
      confirmation: string;
    };
  } = {},
): Promise<string> {
  const db = sql();
  const id = randomUUID();
  await db`
    insert into order_shipment (id, order_id, status, carrier, service, tracking_number, label_url, track_url, cost_centavos, parcels, pickup)
    values (${id}, ${orderId}, 'created', 'estafeta', 'ground', ${opts.trackingNumber ?? "E2E123456789"}, 'https://example.com/guia.pdf', 'https://example.com/rastreo', 17542,
      ${JSON.stringify([{ box: "tabloid", lengthCm: 46, widthCm: 31, heightCm: 10, weightKg: 1.3 }])}::jsonb,
      ${opts.pickup ? JSON.stringify(opts.pickup) : null}::jsonb)`;
  return id;
}

/** A carrier scan of a seeded label, as Envia's webhook stores it. */
export async function seedScan(
  shipmentId: string,
  scan: { status: string; location?: string; at: Date },
): Promise<void> {
  const db = sql();
  await db`
    insert into shipment_event (id, shipment_id, status, location, at, processed_at)
    values (${randomUUID()}, ${shipmentId}, ${scan.status}, ${scan.location ?? null}, ${scan.at}, now())`;
}

/** Moves a seeded order to a stage directly (no event, no email). */
export async function setStage(orderId: string, stage: string): Promise<void> {
  const db = sql();
  await db`update "order" set stage = ${stage} where id = ${orderId}`;
}
