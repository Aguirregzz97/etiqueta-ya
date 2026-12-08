// The site's own address, for share images, the sitemap and robots.txt.
// Vercel sets these variables; production follows the production domain
// (etiquetaya.com once it's connected) without a code change.
type Env = Record<string, string | undefined>;

export function isProduction(env: Env = process.env): boolean {
  return env.VERCEL_ENV === "production";
}

/** No trailing slash. */
export function siteUrl(env: Env = process.env): string {
  if (isProduction(env) && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return "http://localhost:3000";
}
