// Postgres error checks (pure). Drizzle wraps the driver's error in
// `cause`, so both levels are looked at.

const FOREIGN_KEY_VIOLATION = "23503";

/** A write that referenced a row that no longer exists. */
export function isForeignKeyViolation(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e && depth < 3; depth++) {
    if ((e as { code?: unknown }).code === FOREIGN_KEY_VIOLATION) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

const UNIQUE_VIOLATION = "23505";

/** A write that collided with a unique index. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e && depth < 3; depth++) {
    if ((e as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}
