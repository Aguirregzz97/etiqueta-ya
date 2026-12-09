import "server-only";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { isStaffRole } from "@/lib/design-files/access";

/**
 * The signed-in shop staff member, or null for everyone else. The role is
 * read from the database, not the session cookie (cached up to 5 minutes),
 * so a role changed in /admin/usuarios applies on the next request. Once
 * per request.
 */
export const getStaff = cache(
  async (): Promise<{
    userId: string;
    name: string;
    role: "staff" | "owner";
  } | null> => {
    const session = await getSession();
    if (!session) return null;
    let role: unknown;
    try {
      const [row] = await getDb()
        .select({ role: user.role })
        .from(user)
        .where(eq(user.id, session.user.id))
        .limit(1);
      role = row?.role;
    } catch (error) {
      console.error("admin: could not read the role:", error);
      return null;
    }
    if (!isStaffRole(role)) return null;
    return {
      userId: session.user.id,
      name: session.user.name,
      role: role === "owner" ? "owner" : "staff",
    };
  },
);

export function isOwner(staff: { role: string } | null): boolean {
  return staff?.role === "owner";
}

/** For /admin pages and actions: anyone who isn't staff gets the not-found page. */
export async function requireStaff() {
  const staff = await getStaff();
  if (!staff) notFound();
  return staff;
}

/** For owner-only pages (the sales dashboard): everyone else gets 404. */
export async function requireOwner() {
  const staff = await getStaff();
  if (!staff || !isOwner(staff)) notFound();
  return staff;
}
