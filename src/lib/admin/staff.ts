import "server-only";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import { isStaffRole } from "@/lib/design-files/access";

/** The signed-in shop staff member, or null for everyone else. */
export async function getStaff(): Promise<{
  userId: string;
  name: string;
} | null> {
  const session = await getSession();
  if (!session || !isStaffRole(session.user.role)) return null;
  return { userId: session.user.id, name: session.user.name };
}

/** For /admin pages and actions: anyone who isn't staff gets the not-found page. */
export async function requireStaff() {
  const staff = await getStaff();
  if (!staff) notFound();
  return staff;
}
