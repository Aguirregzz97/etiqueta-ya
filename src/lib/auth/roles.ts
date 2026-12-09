// Who a user is to EtiquetaYa. Stored in user.role; users can't change it.
// No imports: scripts/set-role.mts loads this file directly with Node.

export const ROLES = ["customer", "staff", "owner"] as const;
export type Role = (typeof ROLES)[number];
export const DEFAULT_ROLE: Role = "customer";

export function isRole(value: unknown): value is Role {
  return (ROLES as readonly unknown[]).includes(value);
}

/** How each role is shown to the shop (admin pages, account menu). */
export const ROLE_LABEL: Record<Role, string> = {
  customer: "Cliente",
  staff: "Personal",
  owner: "Dueño",
};

/** The role's label; one that isn't known any more shows as stored. */
export function roleLabel(role: string): string {
  return isRole(role) ? ROLE_LABEL[role] : role;
}

export type RoleChangeRefusal = "self" | "same";

/**
 * Whether an owner may move a user from one role to another. Owners can't
 * change their own role, so there is always at least one owner left.
 */
export function roleChangeRefusal(
  actorId: string,
  targetId: string,
  /** As stored: may be a role that isn't known any more. */
  from: string,
  to: Role,
): RoleChangeRefusal | null {
  if (actorId === targetId) return "self";
  if (from === to) return "same";
  return null;
}
