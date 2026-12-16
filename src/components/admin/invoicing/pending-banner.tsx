import { ReceiptTextIcon } from "lucide-react";
import Link from "next/link";
import { facturapiConfigured } from "@/lib/invoicing/facturapi";
import { hasPending, summarizePending } from "@/lib/invoicing/pending";
import { monthText, mtyMonth } from "@/lib/invoicing/period";
import { pendingInvoicing } from "@/lib/invoicing/server";
import { formatCentavos } from "@/lib/orders/email";
import { getSettings } from "@/lib/settings/server";

/**
 * Every admin page: what's waiting to be invoiced. A closed month's
 * factura global is issued by hand on /admin/facturacion (the SAT wants it
 * within about a day of the month's close), and delivered orders with
 * billing data whose invoice didn't go out. Nothing when all is invoiced.
 */
export async function PendingInvoicingBanner() {
  if (!facturapiConfigured()) return null;
  const [rows, { settings }] = await Promise.all([
    pendingInvoicing().catch((error) => {
      console.error("invoicing: pending check failed:", error);
      return [];
    }),
    getSettings(),
  ]);
  const pending = summarizePending(rows, {
    globalFrom: settings.facturacion.globalFrom,
    currentMonth: mtyMonth(new Date()),
  });
  if (!hasPending(pending)) return null;
  return (
    <aside
      className="border-warning/40 bg-warning-soft text-warning flex gap-3 rounded-xl border px-4 py-3 text-sm"
      data-testid="pending-invoicing"
    >
      <ReceiptTextIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <ul className="space-y-1 text-pretty">
        {pending.globals.map((g) => (
          <li key={g.month}>
            <span className="font-medium">
              Falta la factura global de {monthText(g.month)}
            </span>
            : {g.orders} {g.orders === 1 ? "pedido" : "pedidos"} ·{" "}
            {formatCentavos(g.totalCentavos)}. El SAT la pide en las 24 horas
            siguientes al cierre del mes.{" "}
            <Link
              href={`/admin/facturacion?mes=${g.month}`}
              className="font-medium underline underline-offset-2"
            >
              Emitir la global
            </Link>
          </li>
        ))}
        {pending.own.orders > 0 ? (
          <li>
            <span className="font-medium">
              {pending.own.orders}{" "}
              {pending.own.orders === 1
                ? "pedido entregado con datos de facturación no tiene"
                : "pedidos entregados con datos de facturación no tienen"}{" "}
              factura
            </span>{" "}
            ({formatCentavos(pending.own.totalCentavos)}).{" "}
            <Link
              href={`/admin/facturacion${pending.own.oldestMonth ? `?mes=${pending.own.oldestMonth}` : ""}`}
              className="font-medium underline underline-offset-2"
            >
              Ver pedidos
            </Link>
          </li>
        ) : null}
      </ul>
    </aside>
  );
}
