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
  invoiced:
    "Ya se timbró la factura de este pedido: cancélala antes de regresarlo.",
  automatic:
    "Los envíos pasan a Enviado cuando Estafeta escanea su guía. Genera la guía en el pedido, o usa ⋯ en el pedido para hacerlo a mano.",
};

const TOAST_MS = 10_000;
/**
 * However long the pointer, focus or a hidden tab holds it: well under the
 * 15 s after which a delivered order's invoice is stamped
 * (INVOICE_AFTER_UNDO_MS in admin-actions.ts; that one counts from the
 * server's answer, so the network's delay comes off the margin). The
 * server also refuses undoing a delivery whose invoice exists.
 */
const TOAST_MAX_MS = 12_000;
/** Leaving is quicker than arriving. */
const EXIT_MS = 150;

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
  // Leaving: still shown, fading out for EXIT_MS before it's removed.
  const [leaving, setLeaving] = useState(false);
  // The timer lives in refs (the handlers below read only refs and stable
  // setters, so a listener registered once always sees the current state).
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A toast is up and not leaving. */
  const showing = useRef(false);
  /** Its visible time left; counting since `runningSince` (null: held). */
  const remaining = useRef(TOAST_MS);
  const runningSince = useRef<number | null>(null);
  /** The hard limit, however long it's held. */
  const deadline = useRef(0);
  /** What holds it: "pointer", "focus", "hidden". */
  const holds = useRef(new Set<string>());

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  // Takes the time it ran off what's left, and stops counting.
  const pause = () => {
    if (runningSince.current !== null)
      remaining.current -= Date.now() - runningSince.current;
    runningSince.current = null;
  };
  const close = () => {
    showing.current = false;
    pause();
    clear();
    setLeaving(true);
    if (exitTimer.current) clearTimeout(exitTimer.current);
    exitTimer.current = setTimeout(() => {
      setToast(null);
      setLeaving(false);
    }, EXIT_MS);
  };
  // Schedules the close: after the time left, or while held only at the
  // hard limit.
  const schedule = () => {
    clear();
    if (!showing.current) return;
    const toDeadline = Math.max(0, deadline.current - Date.now());
    if (holds.current.size > 0) {
      timer.current = setTimeout(close, toDeadline);
      return;
    }
    runningSince.current = Date.now();
    timer.current = setTimeout(
      close,
      Math.min(Math.max(0, remaining.current), toDeadline),
    );
  };
  const hold = (reason: string) => {
    if (holds.current.has(reason)) return;
    if (holds.current.size === 0) pause();
    holds.current.add(reason);
    schedule();
  };
  const release = (reason: string) => {
    if (!holds.current.delete(reason)) return;
    schedule();
  };

  // A new toast: the full time from now, and a clean slate of holds (a
  // click on the last one's buttons leaves no pointer or focus hold behind:
  // it unmounts without a leave or blur); only a hidden tab carries over.
  useEffect(() => {
    if (!toast) return;
    if (exitTimer.current) clearTimeout(exitTimer.current);
    holds.current = new Set(document.hidden ? ["hidden"] : []);
    remaining.current = TOAST_MS;
    runningSince.current = null;
    deadline.current = Date.now() + TOAST_MAX_MS;
    showing.current = true;
    schedule();
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and stable setters only
  }, [toast]);

  // A hidden tab holds the toast too (nobody can read or undo it there).
  useEffect(() => {
    const onVisibility = () =>
      document.hidden ? hold("hidden") : release("hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and stable setters only
  }, []);

  function run(
    action: () => Promise<AdminActionResult>,
    onOk: (emailFailed: boolean) => StageToastState,
  ) {
    showing.current = false;
    clear();
    setToast(null);
    setLeaving(false);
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

  return {
    toast,
    leaving,
    pending,
    run,
    undo,
    dismiss: close,
    /** On the toast: pointer over it or focus inside holds its timer. */
    holdHandlers: {
      onPointerEnter: () => hold("pointer"),
      onPointerLeave: () => release("pointer"),
      onFocus: () => hold("focus"),
      onBlur: (e: React.FocusEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          release("focus");
      },
    },
  };
}

export function StageToast({
  toast,
  leaving = false,
  pending,
  onUndo,
  onClose,
  holdHandlers,
}: {
  toast: StageToastState | null;
  /** Fading out before it's removed. */
  leaving?: boolean;
  pending: boolean;
  onUndo: () => void;
  onClose: () => void;
  /** Pointer over it or focus inside pauses its timer (useStageToast). */
  holdHandlers?: React.HTMLAttributes<HTMLDivElement>;
}) {
  if (!toast) return null;
  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      data-stage-toast
      {...holdHandlers}
      className={cn(
        "bg-popover text-popover-foreground ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-2 fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl p-3 text-sm shadow-lg ring-1",
        // Out in 150 ms (in: the 150 ms slide above): a fade and 4 px down.
        "transition-[opacity,translate] duration-150 ease-out",
        leaving && "pointer-events-none translate-y-1 opacity-0",
      )}
    >
      {toast.tone === "ok" ? (
        <CheckCircle2Icon
          aria-hidden
          className="text-success size-5 shrink-0"
        />
      ) : (
        <CircleAlertIcon
          aria-hidden
          className={cn(
            "size-5 shrink-0",
            toast.tone === "error" ? "text-destructive" : "text-warning",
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
