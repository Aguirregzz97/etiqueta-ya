// Who a user is to EtiquetaYa. Stored in user.role; users can't change it.
// No imports: scripts/set-role.mts loads this file directly with Node.

export const ROLES = ["customer", "staff", "owner"] as const;
export type Role = (typeof ROLES)[number];
export const DEFAULT_ROLE: Role = "customer";

export function isRole(value: unknown): value is Role {
  return (ROLES as readonly unknown[]).includes(value);
}
