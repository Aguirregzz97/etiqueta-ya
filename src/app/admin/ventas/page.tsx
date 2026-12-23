import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { ChoicesCard } from "@/components/admin/sales/choices-card";
import { CustomersCard } from "@/components/admin/sales/customers-card";
import { KindBars } from "@/components/admin/sales/kind-bars";
import { Operations } from "@/components/admin/sales/operations";
import { PeriodChips } from "@/components/admin/sales/period-chips";
import { SalesChart } from "@/components/admin/sales/sales-chart";
import { StatTile } from "@/components/admin/sales/stat-tile";
import { requireOwner } from "@/lib/admin/staff";
import { parsePeriod } from "@/lib/sales/periods";
import { getSalesReport } from "@/lib/sales/report";

export const metadata: Metadata = { title: "Ventas" };

const card = "bg-card sales-rise rounded-2xl border p-5 shadow-xs";
const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

/** Sales for a period vs the one before. Owner only. */
export default async function VentasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string | string[] }>;
}) {
  await requireOwner();
  const period = parsePeriod((await searchParams).periodo);
  const r = await getSalesReport(period);
  const c = r.current;
  const p = r.previous;
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight">Ventas</h1>
            <p
              className="text-muted-foreground text-sm"
              data-testid="sales-range"
            >
              {r.ranges.label} · comparado con {r.ranges.previousLabel}
            </p>
          </div>
          <PeriodChips active={period} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          index={0}
          testId="tile-sales"
          label="Ventas (IVA incluido)"
          value={c.salesCentavos / 100}
          previous={p.salesCentavos / 100}
          format="mxn"
          sub={`${mxn.format(c.salesBeforeIvaCentavos / 100)} antes de IVA`}
        />
        <StatTile
          index={1}
          testId="tile-orders"
          label="Pedidos pagados"
          value={c.orders}
          previous={p.orders}
          format="int"
        />
        <StatTile
          index={2}
          testId="tile-average"
          label="Ticket promedio"
          // No orders: no average to show or compare.
          value={c.averageCentavos === null ? null : c.averageCentavos / 100}
          previous={
            p.averageCentavos === null ? undefined : p.averageCentavos / 100
          }
          format="mxn"
        />
        <StatTile
          index={3}
          testId="tile-refunds"
          label="Reembolsos"
          value={c.refunds}
          format="int"
          sub={
            c.refunds > 0
              ? `${mxn.format(c.refundsCentavos / 100)} reembolsados`
              : "Ninguno en este periodo"
          }
        />
      </div>

      <section
        className={card}
        style={{ "--i": 4 } as CSSProperties}
        aria-label="Ventas en el tiempo"
      >
        <SalesChart
          data={r.series}
          bucket={r.ranges.bucket}
          extraPrevious={r.ranges.extraPrevious}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className={card} style={{ "--i": 5 } as CSSProperties}>
          <KindBars byKind={r.byKind} top={r.topProducts} />
        </section>
        <section className={card} style={{ "--i": 6 } as CSSProperties}>
          <Operations ops={r.operations} open={r.open} />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section className={card} style={{ "--i": 7 } as CSSProperties}>
          <CustomersCard c={r.customers} />
        </section>
        <section className={card} style={{ "--i": 8 } as CSSProperties}>
          <ChoicesCard c={r.choices} />
        </section>
      </div>
    </div>
  );
}
