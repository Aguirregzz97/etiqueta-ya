import type { SalesReport } from "@/lib/sales/report";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});
const int = new Intl.NumberFormat("es-MX");
const SINGULAR: Record<string, string> = {
  etiquetas: "etiqueta",
  paquetes: "paquete",
  piezas: "pieza",
};

/** Sales per kind of product (ranked bars) and the top products. */
export function KindBars({
  byKind,
  top,
}: {
  byKind: SalesReport["byKind"];
  top: SalesReport["topProducts"];
}) {
  const max = Math.max(1, ...byKind.map((k) => k.salesCentavos));
  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold">Por producto</h2>
      <ul className="space-y-3">
        {byKind.map((k) => (
          <li key={k.kind} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span>{k.label}</span>
              <span className="tabular-nums">
                {mxn.format(k.salesCentavos / 100)}
                <span className="text-muted-foreground text-xs">
                  {" "}
                  · {k.orders} {k.orders === 1 ? "pedido" : "pedidos"}
                </span>
              </span>
            </div>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
                style={{
                  width: `${(k.salesCentavos / max) * 100}%`,
                  background: "var(--chart-1)",
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {top.length ? (
        <div className="space-y-2">
          <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Más vendidos
          </h3>
          <ol className="divide-y text-sm">
            {top.map((p) => (
              <li
                key={`${p.kindLabel}|${p.name}`}
                className="flex items-start justify-between gap-3 py-2"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="text-muted-foreground block text-xs">
                    {p.kindLabel} · {p.orders}{" "}
                    {p.orders === 1 ? "pedido" : "pedidos"} ·{" "}
                    {int.format(p.units)}{" "}
                    {p.units === 1
                      ? (SINGULAR[p.unitWord] ?? p.unitWord)
                      : p.unitWord}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {mxn.format(p.salesCentavos / 100)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
