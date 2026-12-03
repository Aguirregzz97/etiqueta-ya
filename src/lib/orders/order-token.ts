// The token in a customer email's "Ver mi pedido" link: it lets whoever has
// the email open that one order page on any device, without the browser
// cookie or account the order belongs to. Pure (the caller passes the secret).
import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_CHARS = 32;

export function signOrderToken(orderId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`order-link:${orderId}`)
    .digest("base64url")
    .slice(0, TOKEN_CHARS);
}

export function verifyOrderToken(
  orderId: string,
  token: unknown,
  secret: string,
): boolean {
  if (typeof token !== "string" || token.length !== TOKEN_CHARS) return false;
  const expected = Buffer.from(signOrderToken(orderId, secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
