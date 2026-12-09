// /admin/usuarios address parameters. Pure: shared by the page, the query
// and tests.

export const USER_FILTERS = ["todos", "personal", "clientes"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];
export const USERS_PAGE = 50;

/** `?pagina=`: a whole page number from 1; anything else is page 1. */
export function parseUserPage(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100_000) : 1;
}

export function parseUserFilter(value: unknown): UserFilter {
  return (USER_FILTERS as readonly unknown[]).includes(value)
    ? (value as UserFilter)
    : "todos";
}
