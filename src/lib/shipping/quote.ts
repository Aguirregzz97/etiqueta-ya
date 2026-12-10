// Postal codes (pure). Prices come from quoteShipping (server.ts): live
// Envia quotes only.

export const POSTAL_CODE_RE = /^\d{5}$/;

export function isPostalCode(value: unknown): value is string {
  return typeof value === "string" && POSTAL_CODE_RE.test(value);
}
