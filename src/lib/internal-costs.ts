/**
 * Internal cost breakdowns are shown only by `pnpm dev` with ENV=local in
 * .env.local. Next also loads .env.local for `next start`, so require
 * development mode too. Server only (reads the environment).
 */
export function showInternalCosts(): boolean {
  return process.env.ENV === "local" && process.env.NODE_ENV === "development";
}
