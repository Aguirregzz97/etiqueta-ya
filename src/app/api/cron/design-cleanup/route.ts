// Daily cleanup of design files nobody needs (rules in
// src/lib/design-files/cleanup-rules.ts). Vercel Cron calls it in
// production with `Authorization: Bearer <CRON_SECRET>`; `?dry=1` only
// reports what it would delete.
import { isCronAuthorized } from "@/lib/design-files/cleanup-rules";
import { cleanupDesignFiles } from "@/lib/design-files/cleanup";

export const dynamic = "force-dynamic";
// Room for a long backlog (each run stops at its batch anyway).
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  if (
    !isCronAuthorized(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  )
    return new Response(null, { status: 401 });
  const dryRun = new URL(request.url).searchParams.get("dry") === "1";
  const report = await cleanupDesignFiles({ dryRun });
  if (report.errors.length > 0)
    console.error("design cleanup: finished with errors:", report.errors);
  console.info(
    "design cleanup:",
    JSON.stringify({ ...report, errors: undefined }),
  );
  return Response.json(report, {
    status: report.errors.length > 0 ? 500 : 200,
  });
}
