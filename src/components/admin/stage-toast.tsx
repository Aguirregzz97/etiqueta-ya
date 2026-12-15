"use client";

import { CheckCircle2Icon, CircleAlertIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  redoOrder,
  undoOrder,
  type AdminActionResult,
} from "@/lib/orders/admin-actions";
import { stageLabel, type Stage } from "@/lib/orders/stages";
import type { Fulfillment } from "@/lib/shipping/delivery";
import { cn } from "@/lib/utils";

const ERRORS: Record<
  Exclude<AdminActionResult, { ok: true }>["reason"],
  string
> = {
  stale: "Este pedido cambió. Recarga para ver su estado.",
  email: "",
  invalid: "No se pudo hacer ese cambio.",
  automatic:
    "Los envíos pasan a Enviado cuando Estafeta escanea su guía. Genera la guía en el pedido, o usa ⋯ en el pedido para hacerlo a mano.",
};

const TOAST_MS = 10_000;

export interface StageToastState {
  tone: "ok" | "warn" | "error";
  text: string;
  /**
   * Undo the change that produced this toast: moves the order back from
   * `from`, or with `forward` (a step back being undone) forward, no email.
   */
  undo?: { orderId: string; from: Stage; doneText: string; forward?: boolean };
}

/** What staff see after moving an order forward (the status card and the board). */
export function advancedToast(
  orderId: string,
  next: Stage,
  emailFailed: boolean,
  fulfillment: Fulfillment = "pickup",
): StageToastState {
  return {
    tone: emailFailed ? "warn" : "ok",
    text: emailFailed
      ? `Movido a ${stageLabel(next, fulfillment)}. El correo al cliente no se envió.`
      : `Movido a ${stageLabel(next, fulfillment)}. Le avisamos al cliente por correo.`,
    undo: {
      orderId,
      from: next,
      doneText: emailFailed
        ? "Cambio deshecho."
        : "Cambio deshecho. El cliente ya recibió el correo y no se le avisará del cambio.",
    },
  };
}

/**
 * Runs a stage action and keeps the toast that reports it: errors in words,
 * then a refresh so the page shows the real state either way.
 */
export function useStageToast() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<StageToastState | null>(null);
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
    onOk: (emailFailed: boolean) => StageToastState,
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

  function undo() {
    const target = toast?.undo;
    if (!target) return;
    run(
      () =>
        target.forward
          ? redoOrder(target.orderId, target.from)
          : undoOrder(target.orderId, target.from),
      () => ({ tone: "ok", text: target.doneText }),
    );
  }

  return { toast, pending, run, undo, dismiss: () => setToast(null) };
}

export function StageToast({
  toast,
  pending,
  onUndo,
  onClose,
}: {
  toast: StageToastState | null;
  pending: boolean;
  onUndo: () => void;
  onClose: () => void;
}) {
  if (!toast) return null;
  return (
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
      {toast.undo ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={onUndo}>
          Deshacer
        </Button>
      ) : null}
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="Cerrar aviso"
        onClick={onClose}
      >
        <XIcon />
      </Button>
    </div>
  );
}
