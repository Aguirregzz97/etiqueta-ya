// How many design files one person may upload in an hour, so nobody can
// fill the private Blob store. A real customer uploads once per label they
// add to the cart; these limits sit far above that. Pure.

export const UPLOAD_LIMITS = {
  windowMs: 60 * 60 * 1000,
  /** Per account or guest browser. */
  perOwner: 20,
  /**
   * Per IP address: a guest can clear cookies for a new guest id, but not
   * change address so easily. Far higher, since strangers share one: an
   * office, or a mobile carrier's shared address (Telcel, AT&T). It stops a
   * script; the owner limit does the everyday work.
   */
  perIp: 300,
  /** Bytes per IP address, 5 GB (files are up to 50 MB each). */
  perIpBytes: 5 * 1024 * 1024 * 1024,
} as const;

export interface RecentUploads {
  /** Files this account or guest prepared in the window. */
  ownerFiles: number;
  /** Files and bytes from the same IP address in the window; null when unknown. */
  ip: { files: number; bytes: number } | null;
}

/** Whether one more upload of `sizeBytes` goes over a limit. */
export function uploadLimited(
  recent: RecentUploads,
  sizeBytes: number,
): boolean {
  if (recent.ownerFiles >= UPLOAD_LIMITS.perOwner) return true;
  if (!recent.ip) return false;
  return (
    recent.ip.files >= UPLOAD_LIMITS.perIp ||
    recent.ip.bytes + sizeBytes > UPLOAD_LIMITS.perIpBytes
  );
}

/**
 * Loopback and private addresses: not a visitor on the internet. Next.js
 * fills x-forwarded-for with the socket's address when nothing set it, so
 * local development and test runs arrive as "::1" or "127.0.0.1", and all
 * of them would share one limit in staging.
 */
export function isPrivateIp(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    const [a, b] = v4.split(".").map(Number);
    return (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT, inside
    );
  }
  const v6 = ip.toLowerCase();
  return (
    v6 === "::1" ||
    v6 === "::" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe80:")
  );
}

/**
 * The client's public address from the platform's headers; null when
 * unknown or not public (local development, tests).
 */
export function clientIp(headers: {
  get(name: string): string | null;
}): string | null {
  // Vercel sets x-real-ip, and puts the real client first in
  // x-forwarded-for (overwriting what the client sent).
  const ip =
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return ip && !isPrivateIp(ip) ? ip : null;
}
