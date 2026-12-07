"use client";

import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { advanceOrder } from "@/lib/orders/admin-actions";
import type { BoardStage } from "@/lib/orders/board";
import { nextActionLabel, nextStage } from "@/lib/orders/stages";
import type { Fulfillment } from "@/lib/shipping/delivery";
import { ShipDialog } from "./ship-dialog";
import { StageToast, advancedToast, useStageToast } from "./stage-toast";

interface BoardActionsValue {
  pending: boolean;
  advance(orderId: string, stage: BoardStage, fulfillment: Fulfillment): void;
}

const Ctx = createContext<BoardActionsValue | null>(null);

/**
 * Owns the board's undo toast and the "Marcar como enviado" dialog. They live
 * above the cards because a moved card remounts in its new column, which
 * would drop anything kept inside it.
 */
export function BoardActions({ children }: { children: React.ReactNode }) {
  const { toast, pending, run, undo, dismiss } = useStageToast();
  const [shipping, setShipping] = useState<{
    orderId: string;
    stage: BoardStage;
  } | null>(null);

  function advance(
    orderId: string,
    stage: BoardStage,
    fulfillment: Fulfillment,
  ) {
    const next = nextStage(stage);
    if (!next) return;
    // A shipment asks for the carrier and tracking first.
    if (next === "ready" && fulfillment === "shipping") {
      setShipping({ orderId, stage });
      return;
    }
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed, fulfillment),
    );
  }

  return (
    <Ctx.Provider value={{ pending, advance }}>
      {children}
      <ShipDialog
        // A fresh form for each order, never the last one's guía.
        key={shipping?.orderId ?? "none"}
        open={shipping !== null}
        onOpenChange={(open) => {
          if (!open) setShipping(null);
        }}
        pending={pending}
        onConfirm={(shipment) => {
          if (!shipping) return;
          const { orderId, stage } = shipping;
          setShipping(null);
          run(
            () => advanceOrder(orderId, stage, shipment),
            (emailFailed) =>
              advancedToast(orderId, "ready", emailFailed, "shipping"),
          );
        }}
      />
      <StageToast
        toast={toast}
        pending={pending}
        onUndo={undo}
        onClose={dismiss}
      />
    </Ctx.Provider>
  );
}

/** The card's next-step button; sits above the card's stretched link. */
export function AdvanceButton({
  orderId,
  stage,
  fulfillment,
}: {
  orderId: string;
  stage: BoardStage;
  fulfillment: Fulfillment;
}) {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("AdvanceButton needs a BoardActions parent");
  const next = nextStage(stage);
  if (!next) return null;
  return (
    <Button
      size="sm"
      className="relative z-10 mt-3 w-full"
      disabled={ctx.pending}
      onClick={() => ctx.advance(orderId, stage, fulfillment)}
    >
      {nextActionLabel(next, fulfillment)}
      {stage === "ready" ? (
        <CheckIcon data-icon="inline-end" />
      ) : (
        <ArrowRightIcon data-icon="inline-end" />
      )}
    </Button>
  );
}
