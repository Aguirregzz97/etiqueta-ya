// Daily cleanup of design files nobody needs (rules in
// src/lib/design-files/cleanup-rules.ts). Vercel Cron calls it in
// production with `Authorization: Bearer <CRON_SECRET>`; `?dry=1` only
// reports what it would delete. Real runs check in with Sentry's cron
// monitor "design-cleanup" (same schedule as vercel.ts), which emails when
// a run fails or doesn't happen. Without a DSN the check-ins go nowhere.
import * as Sentry from "@sentry/nextjs";
import { isCronAuthorized } from "@/lib/design-files/cleanup-rules";
import { cleanupDesignFiles } from "@/lib/design-files/cleanup";

export const dynamic = "force-dynamic";
// Room for a long backlog (each run stops at its batch anyway).
export const maxDuration = 300;

const MONITOR = "design-cleanup";

export async function GET(request: Request): Promise<Response> {
  if (
    !isCronAuthorized(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  )
    return new Response(null, { status: 401 });
  const dryRun = new URL(request.url).searchParams.get("dry") === "1";
  const checkInId = dryRun
    ? null
    : Sentry.captureCheckIn({ monitorSlug: MONITOR, status: "in_progress" });
  const finish = async (status: "ok" | "error") => {
    if (checkInId === null) return;
    Sentry.captureCheckIn({ checkInId, monitorSlug: MONITOR, status });
    await Sentry.flush(2000);
  };
  try {
    const report = await cleanupDesignFiles({ dryRun });
    if (report.errors.length > 0)
      console.error("design cleanup: finished with errors:", report.errors);
    console.info(
      "design cleanup:",
      JSON.stringify({ ...report, errors: undefined }),
    );
    await finish(report.errors.length > 0 ? "error" : "ok");
    return Response.json(report, {
      status: report.errors.length > 0 ? 500 : 200,
    });
  } catch (error) {
    await finish("error");
    throw error;
  }
}
