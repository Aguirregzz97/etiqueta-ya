import "server-only";
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  type SQL,
} from "drizzle-orm";
import type { Role } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { USERS_PAGE, type UserFilter } from "./user-filters";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  image: string | null;
  /** As stored (normally a Role; an unknown one is shown as is). */
  role: string;
  createdAt: Date;
}

const STAFF_ROLES: Role[] = ["staff", "owner"];

function filterWhere(filter: UserFilter): SQL | undefined {
  if (filter === "personal") return inArray(user.role, STAFF_ROLES);
  if (filter === "clientes") return eq(user.role, "customer");
  return undefined;
}

/** "%" and "_" typed in the search are literal, not wildcards. */
const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * One page of users, newest first, matching the search (name or email) and
 * the filter; plus how many match and the count behind each filter tab.
 */
export async function listUsers({
  q,
  filter,
  page,
}: {
  q: string;
  filter: UserFilter;
  page: number;
}): Promise<{
  rows: UserRow[];
  total: number;
  counts: Record<UserFilter, number>;
}> {
  const db = getDb();
  const search = q
    ? or(ilike(user.name, likeTerm(q)), ilike(user.email, likeTerm(q)))
    : undefined;
  const where = and(search, filterWhere(filter));
  const [rows, [{ total }], byRole] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
        role: user.role,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(where)
      .orderBy(desc(user.createdAt), user.id)
      .limit(USERS_PAGE)
      .offset((page - 1) * USERS_PAGE),
    db.select({ total: count() }).from(user).where(where),
    db
      .select({ role: user.role, n: count() })
      .from(user)
      .where(search)
      .groupBy(user.role),
  ]);
  const of = (roles: string[]) =>
    byRole.filter((r) => roles.includes(r.role)).reduce((a, r) => a + r.n, 0);
  return {
    rows,
    total,
    counts: {
      todos: byRole.reduce((a, r) => a + r.n, 0),
      personal: of(STAFF_ROLES),
      clientes: of(["customer"]),
    },
  };
}
