import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  IssueGlobalButton,
  MonthCsvButton,
} from "@/components/admin/invoicing/global-actions";
import { buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/admin/staff";
import {
  facturapiConfigured,
  facturapiTestMode,
} from "@/lib/invoicing/facturapi";
import { folioOf } from "@/lib/invoicing/issue";
import {
  MONTH_PATTERN,
  monthClosed,
  monthText,
  mtyMonth,
  nextMonth,
  previousMonth,
} from "@/lib/invoicing/period";
import {
  globalsOf,
  ordersDeliveredIn,
  type MonthOrder,
} from "@/lib/invoicing/server";
import { formatCentavos } from "@/lib/orders/email";
import { orderLabel } from "@/lib/orders/types";
import { getSettings } from "@/lib/settings/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Facturación" };

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  timeZone: "America/Monterrey",
});

const STUCK_MS = 60_000;

/** "2026-11-30" in Monterrey (the month the order counts in). */
const isoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Monterrey",
});

/** How an order of the month is invoiced, for the table and the CSV. */
function howInvoiced(o: MonthOrder): {
  text: string;
  tone: "ok" | "warn" | "error" | "muted";
} {
  if (o.own?.status === "valid")
    return { text: `Propia · ${o.own.uuid ?? ""}`, tone: "ok" };
  if (o.own) return { text: "Timbrando…", tone: "warn" };
  if (o.globalId) return { text: "Factura global", tone: "ok" };
  if (o.failed) return { text: `No se timbró: ${o.failed}`, tone: "error" };
  if (o.hasBilling)
    return { text: "Con datos del cliente, sin factura", tone: "warn" };
  return { text: "Va en la global", tone: "muted" };
}

/**
 * The month's invoicing: every order delivered that month and how it's
 * invoiced (its own invoice, or the factura global), the global itself,
 * and a CSV for the accountant.
 */
export default async function FacturacionPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  await requireStaff();
  const { mes } = await searchParams;
  const now = new Date();
  const current = mtyMonth(now);
  const month =
    typeof mes === "string" && MONTH_PATTERN.test(mes) && mes <= current
      ? mes
      : current;

  if (!facturapiConfigured())
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight">Facturación</h1>
        <p className="text-muted-foreground">
          Falta la llave de Facturapi (FACTURAPI_KEY) en este ambiente.
        </p>
      </div>
    );

  const [orders, globals, { settings }] = await Promise.all([
    ordersDeliveredIn(month),
    globalsOf(month),
    getSettings(),
  ]);
  const live = globals.find(
    (g) => g.status === "valid" || g.status === "creating",
  );
  const lastFailed = !live ? globals.find((g) => g.status === "failed") : null;
  const from = settings.facturacion.globalFrom;
  const closed = monthClosed(month, now);
  const inGlobal = orders.filter((o) => o.globalId);
  const pendingGlobal = orders.filter(
    (o) => !o.own && !o.globalId && !o.hasBilling,
  );
  const sum = (list: MonthOrder[]) =>
    list.reduce((s, o) => s + o.totalCentavos, 0);
  const label = monthText(month);

  const csv = [
    ["Pedido", "Entregado", "Total (IVA incluido)", "Factura"],
    ...orders.map((o) => [
      orderLabel(o.number),
      isoDay.format(o.deliveredAt),
      (o.totalCentavos / 100).toFixed(2),
      howInvoiced(o).text,
    ]),
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Facturación</h1>
          <p className="text-muted-foreground max-w-2xl text-sm text-pretty">
            Los pedidos entregados en el mes: los que tienen datos del cliente
            llevan su propia factura; los demás van en la factura global a
            público en general.
            {facturapiTestMode() ? " Modo de prueba: sin validez fiscal." : ""}
          </p>
        </div>
        <nav className="flex items-center gap-1" aria-label="Mes">
          <Link
            href={`/admin/facturacion?mes=${previousMonth(month)}`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
            aria-label="Mes anterior"
          >
            <ChevronLeftIcon />
          </Link>
          <span
            className="min-w-40 text-center font-medium"
            data-testid="invoicing-month"
          >
            {label.charAt(0).toUpperCase() + label.slice(1)}
          </span>
          {month < current ? (
            <Link
              href={`/admin/facturacion?mes=${nextMonth(month)}`}
              className={buttonVariants({ variant: "outline", size: "icon" })}
              aria-label="Mes siguiente"
            >
              <ChevronRightIcon />
            </Link>
          ) : (
            <span className="size-8" />
          )}
        </nav>
      </header>

      <section
        className="bg-card space-y-3 rounded-2xl border p-5"
        data-testid="global-card"
      >
        <h2 className="font-semibold">Factura global de {label}</h2>
        {live?.status === "valid" ? (
          <>
            <p className="text-sm">
              <span className="font-medium">
                {folioOf({
                  series: live.series,
                  folio_number: live.folioNumber,
                }) ?? "Timbrada"}
              </span>
              <span className="text-muted-foreground">
                {" "}
                · {live.uuid} · {inGlobal.length} pedidos ·{" "}
                {formatCentavos(live.totalCentavos ?? sum(inGlobal))}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {(["pdf", "xml"] as const).map((k) => (
                <a
                  key={k}
                  href={`/api/facturas/${live.id}/factura.${k}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <DownloadIcon data-icon="inline-start" />
                  {k.toUpperCase()}
                </a>
              ))}
            </div>
          </>
        ) : live ? (
          now.getTime() - live.createdAt.getTime() > STUCK_MS ? (
            <>
              <p className="text-destructive text-sm">
                Facturapi no respondió al timbrarla.
              </p>
              <IssueGlobalButton
                month={month}
                retry={live.id}
                label="Reintentar (no se timbra dos veces)"
              />
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Timbrando…</p>
          )
        ) : !from || month < from ? (
          <p className="text-muted-foreground text-sm">
            {from
              ? `El panel emite la global desde ${monthText(from)}; la de este mes la hace tu contador.`
              : "El panel aún no emite la factura global: actívala en Ajustes → Facturación (la hace tu contador mientras tanto)."}
          </p>
        ) : !closed ? (
          <p className="text-muted-foreground text-sm">
            Emítela aquí el día 1 del mes siguiente (el SAT la pide en las 24
            horas siguientes al cierre). Por ahora: {pendingGlobal.length}{" "}
            pedidos sin factura propia ({formatCentavos(sum(pendingGlobal))}).
          </p>
        ) : pendingGlobal.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No hay ventas para la factura global.
          </p>
        ) : (
          <>
            {lastFailed ? (
              <p className="text-destructive text-sm">
                No se timbró: {lastFailed.error}
              </p>
            ) : null}
            <p className="text-muted-foreground text-sm">
              {pendingGlobal.length} pedidos sin factura propia ·{" "}
              {formatCentavos(sum(pendingGlobal))}
            </p>
            <IssueGlobalButton month={month} label="Emitir factura global" />
          </>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            Entregados en {label}{" "}
            <span className="text-muted-foreground font-normal">
              · {orders.length} · {formatCentavos(sum(orders))}
            </span>
          </h2>
          {orders.length > 0 ? (
            <MonthCsvButton fileName={`Facturación ${month}.csv`} rows={csv} />
          ) : null}
        </div>
        {orders.length === 0 ? (
          <p className="text-muted-foreground bg-card rounded-2xl border p-5 text-sm">
            Ningún pedido se entregó en {label}.
          </p>
        ) : (
          <div className="bg-card overflow-x-auto rounded-2xl border">
            <table className="w-full text-sm" data-testid="invoicing-table">
              <thead className="text-muted-foreground border-b text-left text-xs">
                <tr>
                  <th className="px-4 py-2 font-medium">Pedido</th>
                  <th className="px-4 py-2 font-medium">Entregado</th>
                  <th className="px-4 py-2 text-right font-medium">Total</th>
                  <th className="px-4 py-2 font-medium">Factura</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {orders.map((o) => {
                  const how = howInvoiced(o);
                  return (
                    <tr key={o.id}>
                      <td className="px-4 py-2">
                        <Link
                          href={`/admin/pedidos/${o.id}`}
                          className="text-brand-ink font-medium hover:underline"
                        >
                          {orderLabel(o.number)}
                        </Link>
                      </td>
                      <td className="px-4 py-2">
                        {dayFormat.format(o.deliveredAt)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatCentavos(o.totalCentavos)}
                      </td>
                      <td
                        className={cn(
                          "max-w-xs truncate px-4 py-2",
                          how.tone === "error" && "text-destructive",
                          how.tone === "warn" &&
                            "text-amber-700 dark:text-amber-400",
                          how.tone === "muted" && "text-muted-foreground",
                        )}
                        title={how.text}
                      >
                        {how.text}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
