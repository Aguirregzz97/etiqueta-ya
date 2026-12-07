"use client";

import {
  ArrowRightIcon,
  CheckCircle2Icon,
  MoreHorizontalIcon,
  ReceiptIcon,
  Undo2Icon,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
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
  refundOrder,
  undoOrder,
} from "@/lib/orders/admin-actions";
import { STAGE_LABEL, type Stage } from "@/lib/orders/stages";
import { cn } from "@/lib/utils";
import { StageToast, advancedToast, useStageToast } from "./stage-toast";

const NEXT_ACTION: Partial<Record<Stage, string>> = {
  in_production: "Pasar a producción",
  ready: "Marcar como listo",
  delivered: "Marcar como entregado",
};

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
  children,
}: {
  orderId: string;
  stage: Stage;
  next: Stage | null;
  /** Where "go back" lands (null when there is nowhere to go). */
  previous: Stage | null;
  /** The timeline and email rows, rendered on the server. */
  children: React.ReactNode;
}) {
  const { toast, pending, run, undo, dismiss } = useStageToast();
  const [refundOpen, setRefundOpen] = useState(false);

  function advance() {
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed),
    );
  }

  function goBack(from: Stage) {
    const target = previous;
    run(
      () => undoOrder(orderId, from),
      () => ({
        tone: "ok",
        text: target
          ? `Regresado a ${STAGE_LABEL[target]}. No se envió correo.`
          : "Cambio deshecho.",
      }),
    );
  }

  function refund() {
    setRefundOpen(false);
    run(
      () => refundOrder(orderId, stage),
      () => ({
        tone: "ok",
        text: "Marcado como reembolsado.",
        undo: { orderId, from: "refunded", doneText: "Se quitó el reembolso." },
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
            {STAGE_LABEL[stage]}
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
              {previous ? (
                <DropdownMenuItem onClick={() => goBack(stage)}>
                  <Undo2Icon />
                  {refunded
                    ? `Quitar reembolso (volver a ${STAGE_LABEL[previous]})`
                    : `Regresar a ${STAGE_LABEL[previous]}`}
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

      {next ? (
        <div className="space-y-1.5">
          <Button
            size="lg"
            className="h-11 w-full text-base"
            disabled={pending}
            onClick={advance}
          >
            {pending ? "Guardando…" : (NEXT_ACTION[next] ?? STAGE_LABEL[next])}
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
              Haz el reembolso en Stripe; aquí solo se registra. No se envía
              correo (Stripe le manda su recibo al cliente).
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

      <StageToast
        toast={toast}
        pending={pending}
        onUndo={undo}
        onClose={dismiss}
      />
    </section>
  );
}
