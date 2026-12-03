"use client";

import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  MoreHorizontalIcon,
  ReceiptIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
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
  type AdminActionResult,
} from "@/lib/orders/admin-actions";
import { STAGE_LABEL, type Stage } from "@/lib/orders/stages";
import { cn } from "@/lib/utils";

const NEXT_ACTION: Partial<Record<Stage, string>> = {
  in_production: "Pasar a producción",
  ready: "Marcar como listo",
  delivered: "Marcar como entregado",
};

const ERRORS: Record<
  Exclude<AdminActionResult, { ok: true }>["reason"],
  string
> = {
  stale: "Este pedido cambió. Recarga para ver su estado.",
  email: "",
  invalid: "No se pudo hacer ese cambio.",
};

const TOAST_MS = 10_000;

interface Toast {
  tone: "ok" | "warn" | "error";
  text: string;
  /** Undo the change that produced this toast (moves back from `stage`). */
  undoFrom?: Stage;
  /** What to say once that undo is done. */
  undoneText?: string;
}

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
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<Toast | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!toast) return;
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);

  function run(
    action: () => Promise<AdminActionResult>,
    onOk: (emailFailed: boolean) => Toast,
  ) {
    setToast(null);
    start(async () => {
      try {
        const result = await action();
        if (result.ok) setToast(onOk(false));
        else if (result.reason === "email") setToast(onOk(true));
        else setToast({ tone: "error", text: ERRORS[result.reason] });
      } catch {
        // Network or server failure (or an expired session): say so instead
        // of falling into the error page; the refresh shows the real state.
        setToast({ tone: "error", text: ERRORS.invalid });
      } finally {
        router.refresh();
      }
    });
  }

  function advance() {
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => ({
        tone: emailFailed ? "warn" : "ok",
        text: emailFailed
          ? `Movido a ${STAGE_LABEL[next]}. El correo al cliente no se envió.`
          : `Movido a ${STAGE_LABEL[next]}. Le avisamos al cliente por correo.`,
        undoFrom: next,
        undoneText: emailFailed
          ? "Cambio deshecho."
          : "Cambio deshecho. El cliente ya recibió el correo y no se le avisará del cambio.",
      }),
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
        undoFrom: "refunded",
        undoneText: "Se quitó el reembolso.",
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

      {toast ? (
        <div
          role={toast.tone === "error" ? "alert" : "status"}
          className="bg-popover text-popover-foreground ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-2 fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl p-3 text-sm shadow-lg ring-1"
        >
          {toast.tone === "ok" ? (
            <CheckCircle2Icon
              aria-hidden
              className="size-5 shrink-0 text-emerald-600"
            />
          ) : (
            <CircleAlertIcon
              aria-hidden
              className={cn(
                "size-5 shrink-0",
                toast.tone === "error" ? "text-destructive" : "text-amber-600",
              )}
            />
          )}
          <span className="min-w-0 flex-1">{toast.text}</span>
          {toast.undoFrom ? (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => {
                const from = toast.undoFrom!;
                const text = toast.undoneText ?? "Cambio deshecho.";
                run(
                  () => undoOrder(orderId, from),
                  () => ({ tone: "ok", text }),
                );
              }}
            >
              Deshacer
            </Button>
          ) : null}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Cerrar aviso"
            onClick={() => setToast(null)}
          >
            <XIcon />
          </Button>
        </div>
      ) : null}
    </section>
  );
}
