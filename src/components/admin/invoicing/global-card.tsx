import { DownloadIcon } from "lucide-react";
import { IssueGlobalButton } from "@/components/admin/invoicing/global-actions";
import { buttonVariants } from "@/components/ui/button";
import { folioOf } from "@/lib/invoicing/folio";
import type { GlobalState, Tone } from "@/lib/invoicing/month-view";
import { monthText, nextMonth } from "@/lib/invoicing/period";
import { formatCentavos } from "@/lib/orders/email";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/admin/status-badge";

const plural = (n: number) => `${n} ${n === 1 ? "pedido" : "pedidos"}`;

/**
 * The month's factura global: a badge for where it stands, one line, and
 * its one action (issue, retry) or its files.
 */
export function GlobalCard({
  month,
  state,
  globalFrom,
  inGlobal,
  awaiting,
}: {
  month: string;
  state: GlobalState;
  globalFrom: string;
  /** Orders in the issued global. */
  inGlobal: { orders: number; totalCentavos: number };
  /** Orders waiting for it. */
  awaiting: { orders: number; totalCentavos: number };
}) {
  const label = monthText(month);
  const [badge, tone]: [string, Tone] = {
    issued: ["Emitida", "ok"],
    stamping: ["Timbrando…", "neutral"],
    stuck: ["Sin respuesta", "error"],
    failed: ["No se timbró", "error"],
    due: ["Por emitir", "warn"],
    open: [
      `Se emite el 1 de ${monthText(nextMonth(month)).split(" de ")[0]}`,
      "neutral",
    ],
    accountant: ["La hace tu contador", "neutral"],
    empty: ["Nada para la global", "neutral"],
  }[state.kind] as [string, Tone];
  const waiting = `${plural(awaiting.orders)} · ${formatCentavos(awaiting.totalCentavos)}`;

  return (
    <section
      className={cn(
        "bg-card space-y-3 rounded-2xl border p-5",
        tone === "warn" && "border-warning/50",
        tone === "error" && "border-destructive/50",
      )}
      data-testid="global-card"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="font-semibold">Factura global de {label}</h2>
        <StatusBadge text={badge} tone={tone} />
      </div>
      {state.kind === "issued" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            <span className="font-medium">
              {folioOf({
                series: state.invoice.series,
                folio_number: state.invoice.folioNumber,
              }) ?? "Timbrada"}
            </span>
            <span className="text-muted-foreground">
              {" "}
              · {plural(inGlobal.orders)} ·{" "}
              {formatCentavos(
                state.invoice.totalCentavos ?? inGlobal.totalCentavos,
              )}
              <span className="block truncate text-xs">
                {state.invoice.uuid}
              </span>
            </span>
          </p>
          <div className="flex gap-2">
            {(["pdf", "xml"] as const).map((k) => (
              <a
                key={k}
                href={`/api/facturas/${state.invoice.id}/factura.${k}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <DownloadIcon data-icon="inline-start" />
                {k.toUpperCase()}
              </a>
            ))}
          </div>
        </div>
      ) : state.kind === "stamping" ? (
        <p className="text-muted-foreground text-sm">
          Facturapi la está timbrando; aparece aquí en un momento.
        </p>
      ) : state.kind === "stuck" ? (
        <>
          <p className="text-destructive text-sm">
            Facturapi no respondió al timbrarla.
          </p>
          <IssueGlobalButton
            month={month}
            retry={state.invoiceId}
            label="Reintentar (no se timbra dos veces)"
          />
        </>
      ) : state.kind === "failed" || state.kind === "due" ? (
        <>
          {state.kind === "failed" ? (
            <p className="text-destructive text-sm">
              {state.error ?? "Facturapi la rechazó."}
            </p>
          ) : null}
          <p className="text-muted-foreground text-sm">
            {waiting} sin factura propia. El SAT la pide en las 24 horas
            siguientes al cierre del mes.
          </p>
          <IssueGlobalButton
            month={month}
            label={
              state.kind === "failed"
                ? "Emitir de nuevo"
                : "Emitir factura global"
            }
          />
        </>
      ) : state.kind === "open" ? (
        <p className="text-muted-foreground text-sm">
          Se emite aquí al cerrar el mes. Por ahora: {waiting}.
        </p>
      ) : state.kind === "accountant" ? (
        <p className="text-muted-foreground text-sm">
          {globalFrom
            ? `El panel emite la global desde ${monthText(globalFrom)}; la de este mes la hace tu contador.`
            : "El panel aún no emite la factura global: actívala en Ajustes → Facturación."}
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          Ningún pedido de este mes va en la factura global.
        </p>
      )}
    </section>
  );
}
