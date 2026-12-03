// Who may use an uploaded design file. Pure: shared by server code and tests.
import type { DesignFormat } from "@/lib/design-file/types";

/** Anonymous browser id for guests' uploads (an unguessable bearer value). */
export const GUEST_COOKIE = "ey_guest";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isGuestId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export interface Requester {
  userId: string | null;
  guestId: string | null;
}

export function canUseDesignFile(
  row: { ownerUserId: string | null; ownerGuestId: string | null },
  who: Requester,
): boolean {
  if (row.ownerUserId) return who.userId === row.ownerUserId;
  if (row.ownerGuestId) return who.guestId === row.ownerGuestId;
  return false;
}

export function designFilePathname(id: string, format: DesignFormat): string {
  return `designs/${id}.${format}`;
}

/** Shop staff may open design files that belong to an order. */
export function isStaffRole(role: unknown): boolean {
  return role === "staff" || role === "owner";
}
