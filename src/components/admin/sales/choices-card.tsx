import type { ChoiceRow } from "@/lib/sales/insights";
import type { SalesReport } from "@/lib/sales/report";

const int = new Intl.NumberFormat("es-MX");

/** Ranked bars: each option's labels against the largest. */
function Bars({ rows, testId }: { rows: ChoiceRow[]; testId: string }) {
  const max = Math.max(1, ...rows.map((r) => r.labels));
  return (
    <ul className="space-y-2" data-testid={testId}>
      {rows.map((r) => (
        <li key={r.label} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              {int.format(r.labels)}
              <span className="text-muted-foreground text-xs">
                {" "}
                etiquetas · {r.orders} {r.orders === 1 ? "pedido" : "pedidos"}
              </span>
            </span>
          </div>
          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
            <div
              className="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{
                width: `${(r.labels / max) * 100}%`,
                background: "var(--chart-1)",
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Group({
  title,
  rows,
  testId,
}: {
  title: string;
  rows: ChoiceRow[];
  testId: string;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-2">
      <h4 className="text-muted-foreground text-xs font-medium">{title}</h4>
      <Bars rows={rows} testId={testId} />
    </div>
  );
}

/** What custom-label orders chose, by labels ordered. */
export function ChoicesCard({ c }: { c: SalesReport["choices"] }) {
  const hasDigital = c.digital.material.length > 0;
  const hasLaser = c.laser.formats.length > 0;
  return (
    <div className="space-y-5" data-testid="sales-choices">
      <h2 className="text-base font-semibold">Lo que piden</h2>
      {!hasDigital && !hasLaser ? (
        <p className="text-muted-foreground text-sm">
          Sin etiquetas personalizadas en este periodo.
        </p>
      ) : null}
      {/* Digital and laser side by side on wide screens. */}
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {hasDigital ? (
          <section className="space-y-4">
            <h3 className="text-sm font-medium">Etiquetas para productos</h3>
            <Group
              title="Material"
              rows={c.digital.material}
              testId="choices-material"
            />
            <Group
              title="Acabado"
              rows={c.digital.laminate}
              testId="choices-laminate"
            />
            <Group
              title="Forma"
              rows={c.digital.shape}
              testId="choices-shape"
            />
            <Group
              title="Tamaños más pedidos"
              rows={c.digital.sizes}
              testId="choices-sizes"
            />
          </section>
        ) : null}
        {hasLaser ? (
          <section className="space-y-4">
            <h3 className="text-sm font-medium">Etiquetas en hoja carta</h3>
            <Group
              title="Formato"
              rows={c.laser.formats}
              testId="choices-formats"
            />
            <Group
              title="Impresión"
              rows={c.laser.print}
              testId="choices-print"
            />
          </section>
        ) : null}
      </div>
    </div>
  );
}
