"use client";

import { DownloadIcon, MailIcon, ReceiptTextIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  staffCancelInvoice,
  staffClearBilling,
  staffIssueInvoice,
  staffRefreshCancellation,
  staffResendInvoice,
  type StaffInvoiceResult,
} from "@/lib/invoicing/actions";
import type { OrderBilling } from "@/lib/invoicing/billing";
import { cfdiUseLabel, taxSystemLabel } from "@/lib/invoicing/catalogs";
import { cn } from "@/lib/utils";

export interface InvoiceItemView {
  id: string;
  status: "creating" | "valid" | "failed" | "canceled";
  folio: string | null;
  uuid: string | null;
  error: string | null;
  cancellationStatus: string | null;
  emailedAt: string | null;
  emailError: string | null;
  createdAt: string;
  /** "creating" for over a minute: Facturapi didn't answer. */
  stuck: boolean;
}

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

/**
 * The order's invoice on /admin/pedidos/[id]: who it's invoiced to (or
 * "factura global"), the stamped invoice with its files, and what staff can
 * do: issue it, retry, resend, cancel, or send the order to the global.
 */
export function InvoiceCard({
  orderId,
  billing,
  delivered,
  refunded,
  invoices,
  global,
  globalIssued,
  testMode,
}: {
  orderId: string;
  billing: OrderBilling | null;
  delivered: boolean;
  refunded: boolean;
  /** The order's own invoices, newest first. */
  invoices: InvoiceItemView[];
  /** The live global it's in ("noviembre de 2026"), if any. */
  global: { id: string; month: string; monthText: string } | null;
  /** Its delivery month's global is out without it ("noviembre de 2026"). */
  globalIssued: string | null;
  testMode: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [motive, setMotive] = useState<"02" | "03">("02");

  const run = (
    action: () => Promise<StaffInvoiceResult>,
    after?: () => void,
  ) => {
    setMessage(null);
    start(async () => {
      const r = await action();
      if (r.ok) {
        after?.();
        if (r.message) setMessage({ ok: true, text: r.message });
      } else setMessage({ ok: false, text: r.message });
      router.refresh();
    });
  };

  const live = invoices.find(
    (i) => i.status === "valid" || i.status === "creating",
  );
  const history = invoices.filter((i) => i !== live);
  const lastFailed = !live ? invoices.find((i) => i.status === "failed") : null;

  return (
    <div className="space-y-3 text-sm" data-testid="invoice-card">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">Factura</p>
        {testMode ? (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[0.7rem] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            Modo de prueba
          </span>
        ) : null}
      </div>

      {global ? (
        <p data-testid="invoice-global">
          En la{" "}
          <Link
            href={`/admin/facturacion?mes=${global.month}`}
            className="text-brand-ink font-medium hover:underline"
          >
            factura global de {global.monthText}
          </Link>
          .
        </p>
      ) : billing ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">A nombre de</dt>
          <dd className="font-medium break-words">{billing.legalName}</dd>
          <dt className="text-muted-foreground">RFC</dt>
          <dd>{billing.rfc}</dd>
          <dt className="text-muted-foreground">CP · Régimen</dt>
          <dd>
            {billing.zip} · {billing.taxSystem}{" "}
            <span className="text-muted-foreground">
              {taxSystemLabel(billing.taxSystem)}
            </span>
          </dd>
          <dt className="text-muted-foreground">Uso</dt>
          <dd>
            {billing.cfdiUse} · {cfdiUseLabel(billing.cfdiUse)}
          </dd>
        </dl>
      ) : (
        <p className="text-muted-foreground" data-testid="invoice-to-global">
          {refunded
            ? "Reembolsado: no se factura."
            : globalIssued
              ? `Sin datos de facturación. La global de ${globalIssued} ya se emitió.`
              : "Sin datos de facturación: irá en la factura global del mes en que se entregue."}
        </p>
      )}

      {live?.status === "valid" ? (
        <div className="space-y-2" data-testid="invoice-live">
          <p>
            <span className="font-medium">
              {live.folio ? `Folio ${live.folio}` : "Timbrada"}
            </span>
            <span className="text-muted-foreground"> · {live.uuid}</span>
          </p>
          {live.cancellationStatus === "pending" ? (
            <p className="text-amber-700 dark:text-amber-400">
              Cancelación pendiente: esperando que el cliente la acepte.
            </p>
          ) : null}
          <p className="text-muted-foreground text-xs">
            {live.emailedAt
              ? `Enviada al cliente ${dateFormat.format(new Date(live.emailedAt))}.`
              : live.emailError
                ? `No se envió: ${live.emailError}`
                : "Aún no se envía al cliente."}
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/facturas/${live.id}/factura.pdf`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <DownloadIcon data-icon="inline-start" />
              PDF
            </a>
            <a
              href={`/api/facturas/${live.id}/factura.xml`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <DownloadIcon data-icon="inline-start" />
              XML
            </a>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => run(() => staffResendInvoice(live.id))}
            >
              <MailIcon data-icon="inline-start" />
              {live.emailedAt ? "Reenviar" : "Enviar"}
            </Button>
            {live.cancellationStatus === "pending" ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => run(() => staffRefreshCancellation(live.id))}
              >
                Revisar cancelación
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                disabled={pending}
                onClick={() => setCancelOpen(true)}
              >
                Cancelar factura
              </Button>
            )}
          </div>
          {refunded ? (
            <p className="text-amber-700 dark:text-amber-400">
              El pedido se reembolsó: cancela la factura (motivo 03) si fue
              total.
            </p>
          ) : null}
        </div>
      ) : live ? (
        <div className="space-y-2">
          <p className="text-muted-foreground" role="status">
            {live.stuck ? "Facturapi no respondió al timbrarla." : "Timbrando…"}
          </p>
          {live.stuck ? (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => staffIssueInvoice(orderId, live.id))}
            >
              Reintentar (no se timbra dos veces)
            </Button>
          ) : null}
        </div>
      ) : billing && !global && !refunded ? (
        <div className="space-y-2">
          {lastFailed ? (
            <p className="text-destructive" role="alert">
              No se timbró: {lastFailed.error}
            </p>
          ) : null}
          {!delivered ? (
            <p className="text-muted-foreground">
              Se timbra y se envía al cliente al marcarlo como entregado.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {delivered ? (
              <Button
                size="sm"
                disabled={pending}
                onClick={() => run(() => staffIssueInvoice(orderId))}
                data-testid="invoice-issue"
              >
                <ReceiptTextIcon data-icon="inline-start" />
                {pending ? "Timbrando…" : "Generar factura"}
              </Button>
            ) : null}
            {!globalIssued ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => run(() => staffClearBilling(orderId))}
              >
                Mandar a la global
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {message ? (
        <p
          className={cn(
            "text-sm",
            message.ok ? "text-muted-foreground" : "text-destructive",
          )}
          role={message.ok ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}

      {history.length > 0 ? (
        <ul className="text-muted-foreground space-y-0.5 text-xs">
          {history.map((i) => (
            <li key={i.id}>
              {i.status === "canceled"
                ? `Cancelada: ${i.folio ?? i.uuid ?? ""}`
                : i.status === "failed"
                  ? `Intento fallido (${dateFormat.format(new Date(i.createdAt))}): ${i.error ?? ""}`
                  : null}
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cancelar la factura?</DialogTitle>
            <DialogDescription>
              Se cancela ante el SAT. Si pasa de $1,000 o tiene más de un día,
              el cliente debe aceptarla (o pasan 3 días hábiles).
            </DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-2 text-sm">
            <legend className="mb-1 font-medium">Motivo</legend>
            {(
              [
                ["02", "Tiene errores (después se puede hacer otra)"],
                ["03", "La venta no se hizo (reembolso total)"],
              ] as const
            ).map(([value, text]) => (
              <label key={value} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="motive"
                  checked={motive === value}
                  onChange={() => setMotive(value)}
                />
                {value} · {text}
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              No, conservarla
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                live &&
                run(
                  () => staffCancelInvoice(live.id, motive),
                  () => setCancelOpen(false),
                )
              }
            >
              Cancelar factura
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
