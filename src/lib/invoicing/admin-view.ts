import "server-only";
// What the admin order page's "Factura" card shows.
import type { InvoiceItemView } from "@/components/admin/invoice-card";
import { getOrder } from "@/lib/orders/server";
import { facturapiConfigured, facturapiTestMode } from "./facturapi";
import { folioOf } from "./issue";
import { monthText, mtyMonth } from "./period";
import { deliveredAt, invoicesOfOrder, liveGlobal } from "./server";

/** Seconds after which a "creating" invoice got no answer (Facturapi gives up at 30). */
const STUCK_MS = 60_000;

/** Null when invoicing is off or the order isn't paid. */
export async function adminInvoiceView(orderId: string) {
  if (!facturapiConfigured()) return null;
  const order = await getOrder(orderId);
  if (!order || order.status !== "paid") return null;
  const [{ own, global }, at] = await Promise.all([
    invoicesOfOrder(orderId),
    order.stage === "delivered" ? deliveredAt(orderId) : null,
  ]);
  const issuedGlobal = at ? await liveGlobal(mtyMonth(at)) : null;
  const now = Date.now();
  const invoices: InvoiceItemView[] = own.map((i) => ({
    id: i.id,
    status: i.status,
    folio: folioOf({ series: i.series, folio_number: i.folioNumber }),
    uuid: i.uuid,
    error: i.error,
    cancellationStatus: i.cancellationStatus,
    emailedAt: i.emailedAt?.toISOString() ?? null,
    emailError: i.emailError,
    createdAt: i.createdAt.toISOString(),
    stuck: i.status === "creating" && now - i.createdAt.getTime() > STUCK_MS,
  }));
  return {
    billing: order.billing,
    delivered: order.stage === "delivered",
    refunded: order.stage === "refunded",
    invoices,
    global: global
      ? {
          id: global.id,
          month: global.month,
          monthText: monthText(global.month),
        }
      : null,
    globalIssued:
      issuedGlobal && !global && !own.some((i) => i.status === "valid")
        ? monthText(issuedGlobal.month)
        : null,
    testMode: facturapiTestMode(),
  };
}
