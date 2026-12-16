"use client";

import {
  CalendarClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  PrinterIcon,
  TriangleAlertIcon,
} from "lucide-react";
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
  cancelShipmentLabel,
  discardStuckLabel,
  generateShipmentLabel,
  type ShipmentActionResult,
} from "@/lib/orders/shipment-actions";
import { pickupText } from "@/lib/shipping/label";

export interface ShipmentView {
  id: string;
  status: "creating" | "created" | "canceled";
  carrierName: string;
  service: string;
  trackingNumber: string | null;
  labelUrl: string | null;
  trackUrl: string | null;
  costCentavos: number | null;
  refundedCentavos: number | null;
  pickup: {
    date: string;
    timeFrom: number;
    timeTo: number;
    confirmation: string | null;
  } | null;
  /** The booked pickup's day passed (the carrier didn't come). */
  pickupOverdue: boolean;
  /** "creating" for over a minute: Envia never answered. */
  stuck: boolean;
}

const mxn = (centavos: number) =>
  (centavos / 100).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });

/**
 * The order's shipping label (guía) through Envia: buy it with the quote
 * the customer paid for, print it (4 × 6 in) or cancel it. Pickups are
 * booked for several labels at once on the Recolecciones page.
 */
export function ShipmentLabel({
  orderId,
  shipments,
  blocked,
}: {
  orderId: string;
  shipments: ShipmentView[];
  /** Why a label can't be made now (null: it can). */
  blocked: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const active = shipments.find((s) => s.status !== "canceled") ?? null;
  const canceled = shipments.filter((s) => s.status === "canceled");

  const run = (
    action: () => Promise<ShipmentActionResult>,
    after?: () => void,
  ) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (result.ok) {
        after?.();
        router.refresh();
      } else setError(result.message);
    });
  };

  return (
    <div className="mt-4 space-y-3 border-t pt-4" data-testid="shipment-label">
      <p className="text-sm font-medium">Guía de envío</p>

      {active?.status === "created" ? (
        <div className="space-y-3 text-sm">
          <div className="space-y-0.5">
            <p>
              {active.carrierName} · {active.service}
              {active.costCentavos !== null ? (
                <span className="text-muted-foreground whitespace-nowrap">
                  {" "}
                  · costo {mxn(active.costCentavos)}
                </span>
              ) : null}
            </p>
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground">Guía</span>
              <span className="font-mono" data-testid="shipment-tracking">
                {active.trackingNumber}
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Copiar número de guía"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(active.trackingNumber ?? "")
                    .then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    });
                }}
              >
                <CopyIcon />
              </Button>
              {copied ? (
                <span className="text-muted-foreground text-xs">Copiado</span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {active.labelUrl ? (
              <a
                href={active.labelUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: "sm" })}
              >
                <PrinterIcon data-icon="inline-start" />
                Imprimir guía (4 × 6)
              </a>
            ) : null}
            {active.trackUrl ? (
              <a
                href={active.trackUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ExternalLinkIcon data-icon="inline-start" />
                Rastrear envío
              </a>
            ) : null}
            {active.pickup && !active.pickupOverdue ? null : (
              <Link
                href="/admin/recolecciones"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <CalendarClockIcon data-icon="inline-start" />
                Programar en Recolecciones
              </Link>
            )}
            {/* Set apart from the everyday actions. */}
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive sm:ml-auto"
              onClick={() => setCancelOpen(true)}
              disabled={pending}
            >
              Cancelar guía
            </Button>
          </div>
          {active.pickup ? (
            <p
              data-testid="shipment-pickup"
              className={active.pickupOverdue ? "text-destructive" : undefined}
            >
              <span
                className={
                  active.pickupOverdue ? undefined : "text-muted-foreground"
                }
              >
                {active.pickupOverdue
                  ? "Recolección vencida (no pasaron): "
                  : "Recolección: "}
              </span>
              {pickupText(active.pickup)}
              {active.pickup.confirmation
                ? ` · confirmación ${active.pickup.confirmation}`
                : ""}
            </p>
          ) : null}
        </div>
      ) : active?.status === "creating" && !active.stuck ? (
        <p className="text-muted-foreground text-sm" role="status">
          Generando guía en Envia… recarga en un momento.
        </p>
      ) : active?.status === "creating" ? (
        <div className="space-y-2 text-sm">
          <p className="text-destructive flex gap-2" role="alert">
            <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            Envia no respondió al crear la guía. Revisa en el panel de Envia si
            existe antes de hacer otra; si no está, descártala.
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => run(() => discardStuckLabel(active.id))}
          >
            Descartar e intentar de nuevo
          </Button>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Se compra en Envia con la paquetería y la caja de la cotización.
          </p>
          {blocked ? (
            <p className="text-muted-foreground text-xs">{blocked}</p>
          ) : null}
          <Button
            size="sm"
            disabled={pending || blocked !== null}
            onClick={() => run(() => generateShipmentLabel(orderId))}
            data-testid="generate-label"
          >
            <PrinterIcon data-icon="inline-start" />
            {pending ? "Generando guía…" : "Generar guía"}
          </Button>
        </div>
      )}

      {error && !cancelOpen ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}

      {canceled.length > 0 ? (
        <ul className="text-muted-foreground space-y-0.5 text-xs">
          {canceled.map((s) => (
            <li key={s.id}>
              Cancelada: {s.carrierName} {s.trackingNumber}
              {s.refundedCentavos !== null
                ? ` · reembolsado ${mxn(s.refundedCentavos)}`
                : ""}
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cancelar la guía?</DialogTitle>
            <DialogDescription>
              Envia regresa el costo a tu saldo si la paquetería todavía no la
              escaneó. Después puedes generar otra.
            </DialogDescription>
          </DialogHeader>
          {active?.pickup && !active.pickupOverdue ? (
            <p className="text-warning text-sm">
              Tiene una recolección programada ({pickupText(active.pickup)}).
              Cancelar la guía no la cambia: ajústala en el panel de Envia.
            </p>
          ) : null}
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              No, conservarla
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                active &&
                run(
                  () => cancelShipmentLabel(active.id),
                  () => setCancelOpen(false),
                )
              }
            >
              Cancelar guía
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
