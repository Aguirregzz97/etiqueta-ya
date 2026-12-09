"use server";

// Owner-only: change a user's role. Re-checks the owner on every call; the
// client sends the role it saw, so a change made meanwhile isn't overwritten.
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStaff, isOwner } from "@/lib/admin/staff";
import { ROLES, roleChangeRefusal } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";

export type RoleChangeResult =
  | { ok: true }
  | {
      ok: false;
      reason: "self" | "same" | "stale" | "gone" | "invalid" | "server";
    };

const input = z.object({
  userId: z.string().min(1).max(200),
  // The role as stored, even one that isn't a known role any more.
  from: z.string().min(1).max(50),
  to: z.enum(ROLES),
});

export async function changeUserRole(
  userId: unknown,
  from: unknown,
  to: unknown,
): Promise<RoleChangeResult> {
  const owner = await getStaff();
  if (!owner || !isOwner(owner)) return { ok: false, reason: "invalid" };
  const parsed = input.safeParse({ userId, from, to });
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const change = parsed.data;
  const refusal = roleChangeRefusal(
    owner.userId,
    change.userId,
    change.from,
    change.to,
  );
  if (refusal) return { ok: false, reason: refusal };
  try {
    // One statement: lock both rows (always in id order, so two owners
    // changing each other wait instead of deadlocking), then change the
    // target only if the actor is still an owner. Of two owners demoting
    // each other at once, the second sees it's no longer an owner, so one
    // owner always remains.
    const result = await getDb().execute(sql`
      with locked as (
        select id, role from "user"
        where id in (${owner.userId}, ${change.userId})
        order by id
        for update
      ), checked as (
        select
          coalesce(bool_or(id = ${owner.userId} and role = 'owner'), false) as actor_owner,
          coalesce(bool_or(id = ${change.userId}), false) as target_exists
        from locked
      ), changed as (
        update "user" set role = ${change.to}, updated_at = now()
        where id = ${change.userId} and role = ${change.from}
          and (select actor_owner from checked)
        returning id
      )
      select
        (select actor_owner from checked) as actor_owner,
        (select target_exists from checked) as target_exists,
        (select count(*) from changed)::int as changed`);
    const row = result.rows[0] as
      | { actor_owner: boolean; target_exists: boolean; changed: number }
      | undefined;
    if (!row?.actor_owner) return { ok: false, reason: "invalid" };
    if (!row.target_exists) return { ok: false, reason: "gone" };
    if (row.changed === 0) return { ok: false, reason: "stale" };
  } catch (error) {
    console.error("admin: role change failed:", error);
    return { ok: false, reason: "server" };
  }
  revalidatePath("/admin/usuarios");
  return { ok: true };
}
