"use client";

import {
  ArrowRightIcon,
  CheckCircle2Icon,
  HandIcon,
  TagIcon,
  MoreHorizontalIcon,
  ReceiptIcon,
  Undo2Icon,
} from "lucide-react";
import { useState } from "react";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  advanceOrder,
  advanceOrderManually,
  refundOrder,
  undoOrder,
} from "@/lib/orders/admin-actions";
import { needsReason, type ManualReason } from "@/lib/orders/manual-move";
import { SECTION } from "@/lib/orders/overview";
import { nextActionLabel, stageLabel, type Stage } from "@/lib/orders/stages";
import type { Fulfillment, Shipment } from "@/lib/shipping/delivery";
import { cn } from "@/lib/utils";
import { ManualMoveDialog } from "./manual-move-dialog";
import { TrackingStatus, type TrackingView } from "./tracking-status";
import { StageToast, advancedToast, useStageToast } from "./stage-toast";

/**
 * The order's current stage and what staff can do with it: one primary
 * button for the next step, an undo toast right after a change, and a menu
 * for going back later or marking a refund.
 */
export function OrderStatusPanel({
  orderId,
  stage,
  next,
  previous,
  fulfillment,
  refundEmailed = false,
  shipDefaults,
  tracking,
  simulateScans = false,
  children,
}: {
  orderId: string;
  stage: Stage;
  next: Stage | null;
  /** Where "go back" lands (null when there is nowhere to go). */
  previous: Stage | null;
  fulfillment: Fulfillment;
  /** The customer already got this order's refund email. */
  refundEmailed?: boolean;
  /** Carrier and tracking of the Envia label, for "Marcar como enviado". */
  shipDefaults?: Shipment;
  /**
   * A shipping order with a live Envia guía: Estafeta's scans move it to
   * Enviado and Entregado (by hand only from ⋯, with a reason).
   */
  tracking?: TrackingView;
  /** Staging and local: "Simular escaneo" (never in production). */
  simulateScans?: boolean;
  /** The timeline and email rows, rendered on the server. */
  children: React.ReactNode;
}) {
  const { toast, pending, run, undo, dismiss } = useStageToast();
  const [refundOpen, setRefundOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const label = (s: Stage) => stageLabel(s, fulfillment);
  // Shipping orders reach Enviado (and, with a guía, Entregado) from
  // Estafeta's scans; by hand only from ⋯ with a reason.
  const tracked = !!tracking;
  const automatic = !!next && needsReason(next, { fulfillment, tracked });

  function moveManually(
    manual: { reason: ManualReason; note?: string },
    shipment?: Shipment,
  ) {
    if (!next) return;
    const to = next;
    setManualOpen(false);
    run(
      () => advanceOrderManually(orderId, stage, manual, shipment),
      (emailFailed) => advancedToast(orderId, to, emailFailed, fulfillment),
    );
  }

  function advance() {
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed, fulfillment),
    );
  }

  function goBack(from: Stage) {
    const target = previous;
    run(
      () => undoOrder(orderId, from),
      () =>
        from === "refunded" && refundEmailed
          ? {
              tone: "warn",
              // The refund email can't be taken back: say so.
              text: `Se quitó el reembolso${target ? ` (regresó a ${label(target)})` : ""}. El cliente ya recibió el correo del reembolso: avísale del cambio.`,
            }
          : {
              tone: "ok",
              text: target
                ? `Regresado a ${label(target)}. No se envió correo.`
                : "Cambio deshecho.",
            },
    );
  }

  function refund() {
    setRefundOpen(false);
    run(
      () => refundOrder(orderId, stage),
      (emailFailed) => ({
        tone: emailFailed ? "warn" : "ok",
        // No "Deshacer": the email already went out. The confirmation
        // dialog is the safeguard; ⋯ → "Quitar reembolso" still exists.
        text: emailFailed
          ? "Marcado como reembolsado. El correo al cliente no se envió."
          : "Marcado como reembolsado. Le avisamos al cliente por correo.",
      }),
    );
  }

  const refunded = stage === "refunded";
  const delivered = stage === "delivered";

  return (
    <section
      aria-label="Estado del pedido"
      className="bg-card space-y-5 rounded-2xl border p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Estado
          </p>
          <p
            data-testid="current-stage"
            className={cn(
              "inline-flex items-center gap-2 text-lg font-semibold",
              refunded && "text-destructive",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-2.5 rounded-full",
                refunded
                  ? "bg-destructive"
                  : delivered
                    ? "bg-emerald-500"
                    : "bg-brand animate-pulse",
              )}
            />
            {label(stage)}
          </p>
        </div>
        {previous || !refunded ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Más acciones"
                  disabled={pending}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {automatic && next ? (
                <DropdownMenuItem
                  onClick={() => setManualOpen(true)}
                  data-testid="manual-move"
                >
                  <HandIcon />
                  Marcar como {label(next).toLowerCase()} a mano…
                </DropdownMenuItem>
              ) : null}
              {previous ? (
                <DropdownMenuItem onClick={() => goBack(stage)}>
                  <Undo2Icon />
                  {refunded
                    ? `Quitar reembolso (volver a ${label(previous)})`
                    : `Regresar a ${label(previous)}`}
                </DropdownMenuItem>
              ) : null}
              {!refunded ? (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setRefundOpen(true)}
                >
                  <ReceiptIcon />
                  Marcar como reembolsado…
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {automatic && tracking ? (
        <TrackingStatus
          orderId={orderId}
          view={tracking}
          simulate={simulateScans}
        />
      ) : automatic ? (
        <div
          className="bg-muted/50 space-y-2 rounded-xl px-3 py-2.5 text-sm"
          data-testid="needs-label"
        >
          <p className="flex items-start gap-2 font-medium">
            <TagIcon
              aria-hidden
              className="text-brand-ink mt-0.5 size-4 shrink-0"
            />
            Genera la guía en Enviar: Estafeta lo pasa a Enviado cuando la
            escanee.
          </p>
          <a
            href={`#${SECTION.ship}`}
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "w-full",
            })}
          >
            Ir a Enviar
          </a>
        </div>
      ) : next ? (
        <div className="space-y-1.5">
          <Button
            size="lg"
            className="h-11 w-full text-base"
            disabled={pending}
            onClick={advance}
          >
            {pending ? "Guardando…" : nextActionLabel(next, fulfillment)}
            {pending ? null : <ArrowRightIcon data-icon="inline-end" />}
          </Button>
          <p className="text-muted-foreground text-center text-xs">
            Le enviaremos un correo al cliente.
          </p>
        </div>
      ) : delivered ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2Icon className="size-4" aria-hidden />
          Pedido completado
        </p>
      ) : refunded ? (
        <p className="bg-destructive/10 text-destructive rounded-xl px-3 py-2.5 text-sm">
          Este pedido se marcó como reembolsado. El reembolso se hace en Stripe.
        </p>
      ) : null}

      {children}

      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Marcar como reembolsado?</DialogTitle>
            <DialogDescription>
              Haz el reembolso en Stripe; aquí se registra y le avisamos al
              cliente por correo (Stripe también le manda su recibo).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancelar
            </DialogClose>
            <Button variant="destructive" onClick={refund}>
              Marcar reembolsado
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {next ? (
        <ManualMoveDialog
          open={manualOpen}
          onOpenChange={setManualOpen}
          pending={pending}
          targetLabel={label(next)}
          tracked={tracked}
          shipping={next === "ready" ? (shipDefaults ?? {}) : undefined}
          onConfirm={moveManually}
        />
      ) : null}
      <StageToast
        toast={toast}
        pending={pending}
        onUndo={undo}
        onClose={dismiss}
      />
    </section>
  );
}
