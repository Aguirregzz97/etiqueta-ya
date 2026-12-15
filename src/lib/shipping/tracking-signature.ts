// Envia's webhook signature (docs.envia.com, Webhooks). Server only: it
// needs node:crypto, and tracking.ts is also used in the browser.
import { createHmac, timingSafeEqual } from "node:crypto";

/** Refuse webhook timestamps older than this (Envia retries for ~4 min). */
export const WEBHOOK_MAX_AGE_MS = 10 * 60_000;

/**
 * Envia's webhook signature (`X-Webhook-Signature: v1=<hex>`): HMAC-SHA256
 * of `<timestamp>.<event>.<raw body>` with the signing secret as is, and a
 * timestamp (Unix ms) no older than WEBHOOK_MAX_AGE_MS. Constant-time.
 */
export function verifyEnviaSignature(input: {
  secret: string;
  signature: string | null;
  timestamp: string | null;
  event: string | null;
  body: string;
  now: number;
}): boolean {
  const { secret, signature, timestamp, event, body, now } = input;
  if (!secret || !signature || !timestamp || !event) return false;
  // Envia documents milliseconds; seconds are read as such too.
  const raw = Number(timestamp);
  const at = raw < 1e12 ? raw * 1000 : raw;
  if (!Number.isFinite(at) || Math.abs(now - at) > WEBHOOK_MAX_AGE_MS)
    return false;
  const given = signature.startsWith("v1=") ? signature.slice(3) : "";
  if (!/^[0-9a-f]{64}$/.test(given)) return false;
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${event}.${body}`)
    .digest("hex");
  return timingSafeEqual(
    Buffer.from(given, "hex"),
    Buffer.from(expected, "hex"),
  );
}
