// Internal cost breakdowns, rendered only on `pnpm dev` with ENV=local (see
// showInternalCosts). Shared frame and table for the digital configurator,
// the laser designer and the Tienda product pages.
import { cn } from "@/lib/utils";

export const usd = (n: number) => `$${n.toFixed(6)}`;
export const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
}).format;
export const pct = (n: number) => `${Math.round(n * 100)}%`;
export const num = (n: number, digits = 4) =>
  Number(n.toFixed(digits)).toString();

export interface BreakdownRow {
  label: string;
  /** Per unit (sheet, planilla), USD; empty for MXN-only rows. */
  usd?: number;
  /** For the whole order or pack, MXN. */
  mxn: number;
  total?: boolean;
}

export function InternalBreakdown({
  facts,
  rows,
  unitLabel,
  orderLabel,
  testId,
  className,
  children,
}: {
  facts: [string, string][];
  rows: BreakdownRow[];
  /** Header of the USD column ("USD/planilla"). */
  unitLabel: string;
  /** Header of the MXN column ("MXN pedido"). */
  orderLabel: string;
  testId: string;
  className?: string;
  /** Replaces the facts and table (e.g. "no cabe"). */
  children?: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "space-y-3 rounded-xl border border-dashed border-amber-500/60 bg-amber-50/40 p-4 text-xs dark:bg-amber-950/20",
        className,
      )}
      data-testid={testId}
    >
      <p className="font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-400">
        Desglose de costos · solo local
      </p>
      {children ?? (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 text-left font-medium">Concepto</th>
                  <th className="py-1 text-right font-medium">{unitLabel}</th>
                  <th className="py-1 text-right font-medium">{orderLabel}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.label}
                    className={cn(r.total && "border-t font-semibold")}
                  >
                    <td className="py-1 pr-2">{r.label}</td>
                    <td className="py-1 text-right">
                      {r.usd === undefined ? "" : usd(r.usd)}
                    </td>
                    <td className="py-1 text-right">{mxn(r.mxn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
