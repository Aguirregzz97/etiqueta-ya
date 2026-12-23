import Link from "next/link";
import type { SalesReport } from "@/lib/sales/report";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

/** A thin bar split in two, the parts 2 px apart, widths animated. */
export function Split({
  a,
  b,
  testId,
}: {
  a: number;
  b: number;
  testId: string;
}) {
  const total = a + b;
  return (
    <div
      className="bg-muted flex h-2.5 gap-0.5 overflow-hidden rounded-full"
      data-testid={testId}
    >
      {total > 0 ? (
        <>
          <div
            className="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{
              width: `${(a / total) * 100}%`,
              background: "var(--chart-1)",
            }}
          />
          <div
            className="h-full flex-1 rounded-full"
            style={{ background: "var(--chart-2)" }}
          />
        </>
      ) : null}
    </div>
  );
}

export function Legend({ items }: { items: [string, string][] }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map(([color, text]) => (
        <span key={text} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2.5 rounded-sm"
            style={{ background: color }}
          />
          {text}
        </span>
      ))}
    </p>
  );
}

/** Delivery split, the job charge, and what's open right now. */
export function Operations({
  ops,
  open,
}: {
  ops: SalesReport["operations"];
  open: SalesReport["open"];
}) {
  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold">Operación</h2>
      <section className="space-y-2">
        <h3 className="text-muted-foreground text-sm">Entrega</h3>
        <Split a={ops.shipping} b={ops.pickup} testId="ops-delivery" />
        <Legend
          items={[
            ["var(--chart-1)", `Envío ${ops.shipping}`],
            ["var(--chart-2)", `Recoger ${ops.pickup}`],
          ]}
        />
      </section>
      <section className="space-y-2">
        <h3 className="text-muted-foreground text-sm">Cargo por trabajo</h3>
        <Split a={ops.charged} b={ops.waived} testId="ops-charge" />
        <Legend
          items={[
            [
              "var(--chart-1)",
              `Cobrado ${ops.charged} · ${mxn.format(ops.chargedCentavos / 100)}`,
            ],
            ["var(--chart-2)", `Sin cargo ${ops.waived}`],
          ]}
        />
        {ops.unknown > 0 ? (
          <p className="text-muted-foreground text-xs">
            {ops.unknown} {ops.unknown === 1 ? "producto" : "productos"} sin
            dato (pedidos anteriores a registrarlo).
          </p>
        ) : null}
      </section>
      <section className="space-y-2">
        <h3 className="text-muted-foreground text-sm">En curso ahora</h3>
        <Link
          href="/admin/pedidos"
          className="hover:bg-muted/60 -mx-2 flex flex-wrap gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors"
        >
          {(
            [
              ["Nuevo", open.new],
              ["En producción", open.inProduction],
              ["Listo / Enviado", open.ready],
            ] as const
          ).map(([label, n]) => (
            <span
              key={label}
              className="bg-muted rounded-full px-2.5 py-0.5 tabular-nums"
            >
              {label} <span className="font-semibold">{n}</span>
            </span>
          ))}
          <span className="text-brand-ink ml-auto text-xs font-medium">
            Ver tablero →
          </span>
        </Link>
      </section>
    </div>
  );
}
