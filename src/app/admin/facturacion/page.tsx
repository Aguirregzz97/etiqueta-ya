import type { Metadata } from "next";
import { GlobalCard } from "@/components/admin/invoicing/global-card";
import { MonthDownloadMenu } from "@/components/admin/invoicing/global-actions";
import {
  MonthOrders,
  type MonthRow,
} from "@/components/admin/invoicing/month-orders";
import { MonthPicker } from "@/components/admin/invoicing/month-picker";
import { requireStaff } from "@/lib/admin/staff";
import {
  facturapiConfigured,
  facturapiTestMode,
} from "@/lib/invoicing/facturapi";
import {
  globalStateOf,
  invoiceStateOf,
  monthMark,
  totalsByCategory,
  type Category,
} from "@/lib/invoicing/month-view";
import {
  MONTH_PATTERN,
  monthText,
  monthsOfYear,
  mtyMonth,
} from "@/lib/invoicing/period";
import {
  globalsBetween,
  validInvoicesOf,
  ordersDeliveredBetween,
  type MonthOrder,
} from "@/lib/invoicing/server";
import { formatCentavos } from "@/lib/orders/email";
import { orderLabel } from "@/lib/orders/types";
import { getSettings } from "@/lib/settings/server";

export const metadata: Metadata = { title: "Facturación" };

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  timeZone: "America/Monterrey",
});

/**
 * Invoicing by month: which months need staff (the strip), how each
 * delivered order of the chosen month is invoiced (its own invoice, the
 * factura global, still to do, a problem), the global itself, and every
 * invoice to download, alone or all of the month in one ZIP.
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

  // The chosen month's year, up to this month.
  const year = Number(month.slice(0, 4));
  const yearMonths = monthsOfYear(year);
  const first = yearMonths[0];
  const last = yearMonths[11] < current ? yearMonths[11] : current;
  const [orders, globals, monthInvoices, { settings }] = await Promise.all([
    ordersDeliveredBetween(first, last),
    globalsBetween(first, last),
    // What the ZIP holds (by the invoice's month), for its count.
    validInvoicesOf(month),
    getSettings(),
  ]);
  const globalFrom = settings.facturacion.globalFrom;

  const byMonth = new Map<string, MonthOrder[]>();
  for (const o of orders)
    byMonth.set(o.month, [...(byMonth.get(o.month) ?? []), o]);

  const view = (m: string) => {
    const list = byMonth.get(m) ?? [];
    const liveGlobal = globals.some(
      (g) => g.month === m && (g.status === "valid" || g.status === "creating"),
    );
    const rows = list.map((o) => ({
      order: o,
      state: invoiceStateOf(o, { liveGlobal, globalFrom, now }),
    }));
    const awaiting = rows.filter((r) => r.state.awaitsGlobal);
    const global = globalStateOf(m, globals, {
      currentMonth: current,
      globalFrom,
      awaiting: awaiting.length,
      now,
    });
    return { rows, awaiting, global };
  };

  const months = yearMonths.map((m) => {
    if (m > current) return { month: m, mark: null };
    const v = view(m);
    return {
      month: m,
      mark: monthMark(
        m,
        v.rows.map((r) => r.state),
        { currentMonth: current, global: v.global.kind, globalFrom },
      ),
    };
  });
  const currentYear = Number(current.slice(0, 4));

  const { rows, awaiting, global } = view(month);
  const sum = (list: { order: MonthOrder }[]) =>
    list.reduce((s, r) => s + r.order.totalCentavos, 0);
  const totals = totalsByCategory(
    rows.map((r) => ({ state: r.state, totalCentavos: r.order.totalCentavos })),
  );
  const totalsText = Object.fromEntries(
    Object.entries(totals).map(([k, t]) => [
      k,
      { orders: t.orders, total: formatCentavos(t.totalCentavos) },
    ]),
  ) as Record<Category, { orders: number; total: string }>;
  const inGlobal = rows.filter((r) => r.order.globalId);
  const validCount = monthInvoices.filter((i) => i.facturapiId).length;
  // A global with nothing to show or do stays out of an empty month.
  const showGlobal =
    rows.length > 0 ||
    (global.kind !== "empty" && global.kind !== "accountant");
  const label = monthText(month);
  const tableRows: MonthRow[] = rows.map(({ order, state }) => ({
    id: order.id,
    label: orderLabel(order.number),
    day: dayFormat.format(order.deliveredAt).replace(".", ""),
    total: formatCentavos(order.totalCentavos),
    state,
  }));

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Facturación</h1>
        <p className="text-muted-foreground max-w-2xl text-sm text-pretty">
          Cada pedido entregado lleva su propia factura si el cliente dio sus
          datos; los demás van en la factura global del mes.
          {facturapiTestMode() ? " Modo de prueba: sin validez fiscal." : ""}
        </p>
      </header>

      <MonthPicker
        year={year}
        months={months}
        selected={month}
        previousYearHref={`/admin/facturacion?mes=${year - 1}-12`}
        nextYearHref={
          year < currentYear
            ? `/admin/facturacion?mes=${year + 1 === currentYear ? current : `${year + 1}-12`}`
            : null
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            className="text-xl font-semibold tracking-tight first-letter:uppercase"
            data-testid="invoicing-month"
          >
            {label}
          </h2>
          <p className="text-muted-foreground text-sm tabular-nums">
            {rows.length}{" "}
            {rows.length === 1 ? "pedido entregado" : "pedidos entregados"} ·{" "}
            {formatCentavos(sum(rows))}
          </p>
        </div>
        {validCount > 0 ? (
          <MonthDownloadMenu month={month} count={validCount} />
        ) : null}
      </div>

      {showGlobal ? (
        <GlobalCard
          month={month}
          state={global}
          globalFrom={globalFrom}
          inGlobal={{ orders: inGlobal.length, totalCentavos: sum(inGlobal) }}
          awaiting={{ orders: awaiting.length, totalCentavos: sum(awaiting) }}
        />
      ) : null}
      {rows.length === 0 ? (
        <p className="text-muted-foreground bg-card rounded-2xl border p-5 text-sm">
          Ningún pedido se entregó en {label}.
        </p>
      ) : (
        <MonthOrders key={month} rows={tableRows} totals={totalsText} />
      )}
    </div>
  );
}
