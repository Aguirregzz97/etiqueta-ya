"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  advanceOrder,
  refundOrder,
  undoOrder,
  type AdminActionResult,
} from "@/lib/orders/admin-actions";
import { STAGE_LABEL, type Stage } from "@/lib/orders/stages";

const MESSAGES: Record<
  Exclude<AdminActionResult, { ok: true }>["reason"],
  string
> = {
  stale: "Este pedido cambió. Recarga para ver su estado.",
  email: "Se guardó el cambio, pero el correo al cliente no se envió.",
  invalid: "No se pudo hacer ese cambio.",
};

export function OrderActions({
  orderId,
  stage,
  next,
  canUndo,
  canRefund,
}: {
  orderId: string;
  stage: Stage;
  next: Stage | null;
  canUndo: boolean;
  canRefund: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState<"undo" | "refund" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function run(action: () => Promise<AdminActionResult>) {
    setMessage(null);
    setConfirming(null);
    start(async () => {
      const result = await action();
      if (!result.ok) setMessage(MESSAGES[result.reason]);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {next ? (
          <Button
            disabled={pending}
            onClick={() => run(() => advanceOrder(orderId, stage))}
          >
            Pasar a {STAGE_LABEL[next]}
          </Button>
        ) : null}
        {canUndo && confirming !== "undo" ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setConfirming("undo")}
          >
            Deshacer
          </Button>
        ) : null}
        {canRefund && confirming !== "refund" ? (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => setConfirming("refund")}
          >
            Marcar reembolsado
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <div
          role="group"
          aria-label="Confirmar"
          className="bg-muted flex flex-wrap items-center gap-2 rounded-xl p-3 text-sm"
        >
          <span>
            {confirming === "undo"
              ? "¿Regresar el pedido un paso? No se envía correo."
              : "¿Marcar como reembolsado? Haz el reembolso en Stripe; aquí solo se registra."}
          </span>
          <Button
            size="sm"
            variant={confirming === "refund" ? "destructive" : "default"}
            disabled={pending}
            onClick={() =>
              run(() =>
                confirming === "undo"
                  ? undoOrder(orderId, stage)
                  : refundOrder(orderId, stage),
              )
            }
          >
            Confirmar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
            Cancelar
          </Button>
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}
