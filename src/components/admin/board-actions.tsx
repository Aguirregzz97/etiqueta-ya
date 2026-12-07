"use client";

import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { createContext, useContext } from "react";
import { Button } from "@/components/ui/button";
import { advanceOrder } from "@/lib/orders/admin-actions";
import type { BoardStage } from "@/lib/orders/board";
import { nextStage } from "@/lib/orders/stages";
import { StageToast, advancedToast, useStageToast } from "./stage-toast";

const NEXT_ACTION: Record<BoardStage, string> = {
  new: "Pasar a producción",
  in_production: "Marcar como listo",
  ready: "Marcar como entregado",
};

interface BoardActionsValue {
  pending: boolean;
  advance(orderId: string, stage: BoardStage): void;
}

const Ctx = createContext<BoardActionsValue | null>(null);

/**
 * Owns the board's undo toast. It lives above the cards because a moved card
 * remounts in its new column, which would drop a toast kept inside it.
 */
export function BoardActions({ children }: { children: React.ReactNode }) {
  const { toast, pending, run, undo, dismiss } = useStageToast();
  function advance(orderId: string, stage: BoardStage) {
    const next = nextStage(stage);
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed),
    );
  }
  return (
    <Ctx.Provider value={{ pending, advance }}>
      {children}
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
}: {
  orderId: string;
  stage: BoardStage;
}) {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("AdvanceButton needs a BoardActions parent");
  return (
    <Button
      size="sm"
      className="relative z-10 mt-3 w-full"
      disabled={ctx.pending}
      onClick={() => ctx.advance(orderId, stage)}
    >
      {NEXT_ACTION[stage]}
      {stage === "ready" ? (
        <CheckIcon data-icon="inline-end" />
      ) : (
        <ArrowRightIcon data-icon="inline-end" />
      )}
    </Button>
  );
}
