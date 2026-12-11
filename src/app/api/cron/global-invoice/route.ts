// The factura global for the month that just ended: Vercel Cron calls it
// every day (production only) with `Authorization: Bearer <CRON_SECRET>`;
// it does nothing once that month's global exists or has no sales, so the
// first days of each month cover a failed run.
import { isCronAuthorized } from "@/lib/design-files/cleanup-rules";
import { facturapiConfigured } from "@/lib/invoicing/facturapi";
import { issueGlobalInvoice } from "@/lib/invoicing/issue";
import { mtyMonth, previousMonth } from "@/lib/invoicing/period";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  if (
    !isCronAuthorized(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  )
    return new Response(null, { status: 401 });
  if (!facturapiConfigured())
    return Response.json({ skipped: "FACTURAPI_KEY not set" });
  const month = previousMonth(mtyMonth(new Date()));
  const result = await issueGlobalInvoice(month, { byUserId: null });
  if (!result.ok)
    console.error(`invoicing: global for ${month} failed:`, result.message);
  return Response.json({ month, ...result }, { status: result.ok ? 200 : 500 });
}
