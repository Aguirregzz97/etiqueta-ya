import type { SalesReport } from "@/lib/sales/report";
import { Legend, Split } from "./operations";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});
const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("es-MX")} ${n === 1 ? one : many}`;

/** Customers in the period: new vs returning, and the top spenders. */
export function CustomersCard({ c }: { c: SalesReport["customers"] }) {
  if (c.total === 0) {
    return (
      <div className="space-y-2">
        <h2 className="text-base font-semibold">Clientes</h2>
        <p className="text-muted-foreground text-sm">
          Sin pedidos pagados en este periodo.
        </p>
      </div>
    );
  }
  const share = c.salesCentavos
    ? Math.round((c.returningSalesCentavos / c.salesCentavos) * 100)
    : 0;
  return (
    <div className="space-y-5" data-testid="sales-customers">
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">Clientes</h2>
          <p className="text-2xl font-semibold tabular-nums">{c.total}</p>
        </div>
        <Split a={c.new} b={c.returning} testId="customers-split" />
        <Legend
          items={[
            ["var(--chart-1)", `Nuevos ${c.new}`],
            ["var(--chart-2)", `Regresaron ${c.returning}`],
          ]}
        />
        <p className="text-muted-foreground text-xs text-pretty">
          {c.returning > 0
            ? `Los que regresaron trajeron ${mxn.format(c.returningSalesCentavos / 100)} (${share} % de las ventas).`
            : "Ninguno había comprado antes de este periodo."}
          {c.repeatInPeriod > 0
            ? ` ${plural(c.repeatInPeriod, "cliente nuevo compró", "clientes nuevos compraron")} más de una vez en el periodo.`
            : ""}
        </p>
      </div>
      <div className="space-y-2">
        <h3 className="text-muted-foreground text-xs font-medium">
          Los que más compraron
        </h3>
        <ol className="divide-y text-sm">
          {c.top.map((row) => (
            <li
              key={row.key}
              className="flex items-start justify-between gap-3 py-2"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{row.label}</span>
                <span className="text-muted-foreground block text-xs">
                  {plural(row.orders, "pedido", "pedidos")}
                  {row.returning ? " · ya había comprado" : ""}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                {mxn.format(row.salesCentavos / 100)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
