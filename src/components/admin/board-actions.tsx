"use client";

import { ArrowRightIcon, CheckIcon, ScanLineIcon, TagIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { needsReason } from "@/lib/orders/manual-move";
import { advanceOrder, undoOrder } from "@/lib/orders/admin-actions";
import { BOARD_STAGES, dropAction, type BoardStage } from "@/lib/orders/board";
import { nextActionLabel, nextStage, stageLabel } from "@/lib/orders/stages";
import type { Fulfillment } from "@/lib/shipping/delivery";
import { StageToast, advancedToast, useStageToast } from "./stage-toast";

/** The card being dragged, while a drag is on. */
interface Dragged {
  orderId: string;
  stage: BoardStage;
  fulfillment: Fulfillment;
}

interface BoardActionsValue {
  pending: boolean;
  /** A mouse or trackpad: phones would start drags on a long press. */
  canDrag: boolean;
  advance(orderId: string, stage: BoardStage, fulfillment: Fulfillment): void;
  dragged: Dragged | null;
  setDragged(card: Dragged | null): void;
  /** Drops the dragged card on a column (advance, back, or nothing). */
  dropOn(to: BoardStage): void;
  /** Phones show one column at a time: this one. */
  shown: BoardStage;
  setShown(stage: BoardStage): void;
}

const Ctx = createContext<BoardActionsValue | null>(null);

const FINE_POINTER = "(pointer: fine)";

function useFinePointer(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(FINE_POINTER);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(FINE_POINTER).matches,
    () => false,
  );
}

/**
 * Owns the board's undo toast and, on phones, which column shows. They
 * live above the cards because a moved card remounts in its new column,
 * which would drop anything kept inside it.
 */
export function BoardActions({ children }: { children: React.ReactNode }) {
  const { toast, leaving, pending, run, undo, dismiss, holdHandlers } =
    useStageToast();
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [shown, setShown] = useState<BoardStage>("new");
  const canDrag = useFinePointer();

  function advance(
    orderId: string,
    stage: BoardStage,
    fulfillment: Fulfillment,
  ) {
    const next = nextStage(stage);
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed, fulfillment),
    );
  }

  /** Like "Regresar a …" on the order page: no email, but with an undo. */
  function back(orderId: string, stage: BoardStage, fulfillment: Fulfillment) {
    const to = BOARD_STAGES[BOARD_STAGES.indexOf(stage) - 1];
    if (!to) return;
    run(
      () => undoOrder(orderId, stage),
      () => ({
        tone: "ok",
        text: `Regresado a ${stageLabel(to, fulfillment)}. No se envió correo.`,
        // Forward again without a second email to the customer.
        undo: {
          orderId,
          from: to,
          forward: true,
          doneText: "Cambio deshecho. No se envió correo.",
        },
      }),
    );
  }

  function dropOn(to: BoardStage) {
    const card = dragged;
    setDragged(null);
    if (!card || pending) return;
    const action = dropAction(card.stage, to, card.fulfillment === "shipping");
    if (action === "advance")
      advance(card.orderId, card.stage, card.fulfillment);
    else if (action === "back")
      back(card.orderId, card.stage, card.fulfillment);
  }

  return (
    <Ctx.Provider
      value={{
        pending,
        canDrag,
        advance,
        dragged,
        setDragged,
        dropOn,
        shown,
        setShown,
      }}
    >
      {children}
      <StageToast
        toast={toast}
        leaving={leaving}
        pending={pending}
        onUndo={undo}
        onClose={dismiss}
        holdHandlers={holdHandlers}
      />
    </Ctx.Provider>
  );
}

/**
 * The card's next-step button; sits above the card's stretched link.
 * Shipping orders get no "Marcar como enviado" (`needsReason`): with a
 * guía Estafeta's scans move them, without one it points to generating it;
 * by hand only from the order page's ⋯.
 */
export function AdvanceButton({
  orderId,
  stage,
  fulfillment,
  tracked = false,
}: {
  orderId: string;
  stage: BoardStage;
  fulfillment: Fulfillment;
  tracked?: boolean;
}) {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("AdvanceButton needs a BoardActions parent");
  const next = nextStage(stage);
  if (!next) return null;
  if (needsReason(next, { fulfillment, tracked }))
    return tracked ? (
      <p
        className="text-muted-foreground mt-3 flex items-center justify-center gap-1.5 rounded-md border border-dashed py-1.5 text-xs"
        data-testid="board-automatic"
      >
        <ScanLineIcon aria-hidden className="size-3.5" />
        Automático: se mueve con Estafeta
      </p>
    ) : (
      // Not shipped without a guía: generate it (Estafeta then moves it).
      <Link
        href={`/admin/pedidos/${orderId}#enviar`}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "relative z-10 mt-3 w-full",
        )}
        data-testid="board-needs-label"
      >
        <TagIcon data-icon="inline-start" />
        Genera la guía para enviarlo
      </Link>
    );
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

function useBoard() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("Board pieces need a BoardActions parent");
  return ctx;
}

/** A card that can be dragged to the next or previous column. */
export function DraggableCard({
  orderId,
  stage,
  fulfillment,
  testId,
  className,
  children,
}: {
  orderId: string;
  stage: BoardStage;
  fulfillment: Fulfillment;
  testId: string;
  className?: string;
  children: ReactNode;
}) {
  const { dragged, setDragged, pending, canDrag } = useBoard();
  const lifted = dragged?.orderId === orderId;
  // A press on the button is a click, even if the mouse slips a little.
  const onButton = useRef(false);
  // A refresh can move the card to another column mid-drag; the old element
  // never gets its dragend, so let go of the drag when it unmounts.
  const liftedNow = useRef(lifted);
  useEffect(() => {
    liftedNow.current = lifted;
  });
  useEffect(
    () => () => {
      if (liftedNow.current) setDragged(null);
    },
    [setDragged],
  );
  return (
    <li
      draggable={canDrag && !pending}
      data-testid={testId}
      onPointerDown={(e) => {
        onButton.current =
          e.target instanceof Element && e.target.closest("button") !== null;
      }}
      onDragStart={(e) => {
        if (onButton.current) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = "move";
        // Firefox only starts a drag that carries some data.
        e.dataTransfer.setData("text/plain", orderId);
        setDragged({ orderId, stage, fulfillment });
      }}
      onDragEnd={() => setDragged(null)}
      className={cn(
        canDrag && "cursor-grab active:cursor-grabbing",
        lifted && "opacity-50",
        className,
      )}
    >
      {children}
    </li>
  );
}

/** A column that takes the dragged card when it's one step away. */
export function DropColumn({
  stage,
  label,
  testId,
  className,
  children,
}: {
  stage: BoardStage;
  label: string;
  testId: string;
  className?: string;
  children: ReactNode;
}) {
  const { dragged, dropOn, shown } = useBoard();
  const [over, setOver] = useState(false);
  const accepts =
    dragged !== null &&
    dropAction(dragged.stage, stage, dragged.fulfillment === "shipping") !==
      null;
  return (
    <section
      aria-label={label}
      data-testid={testId}
      data-drop={accepts ? "" : undefined}
      onDragOver={(e) => {
        if (!accepts) return;
        // Allowing the drop is what preventDefault means here.
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(e) => {
        // Moving between the column's own cards and heading isn't leaving.
        const into = e.relatedTarget;
        if (into instanceof Node && e.currentTarget.contains(into)) return;
        setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (accepts) dropOn(stage);
      }}
      className={cn(
        "transition-colors",
        // Where the card can go: dashed outline; under the pointer: solid.
        accepts && "outline-brand/50 outline-2 outline-offset-2 outline-dashed",
        accepts && over && "bg-brand/10 outline-brand outline-solid",
        // Phones: one column at a time (BoardColumnSwitch).
        stage !== shown && "max-md:hidden",
        className,
      )}
    >
      {children}
    </section>
  );
}

/**
 * Phones: which column the board shows (Nuevo · En producción · Listo),
 * with each one's count, instead of three columns stacked into one long
 * scroll. Hidden from tablets up, where the columns sit side by side.
 */
export function BoardColumnSwitch({
  columns,
}: {
  columns: { stage: BoardStage; label: string; total: number }[];
}) {
  const { shown, setShown } = useBoard();
  return (
    // A segmented control (pressed buttons), not tabs: no arrow keys or
    // linked panels to promise.
    <div
      role="group"
      aria-label="Columna que se muestra"
      className="bg-muted grid grid-cols-3 gap-1 rounded-xl p-1 md:hidden"
      data-testid="board-column-switch"
    >
      {columns.map((c) => {
        const active = c.stage === shown;
        return (
          <button
            key={c.stage}
            type="button"
            aria-pressed={active}
            onClick={() => setShown(c.stage)}
            className={cn(
              // Presses like the Button (0.97, 160 ms ease-out).
              "focus-visible:ring-ring flex min-h-11 flex-col items-center justify-center rounded-lg px-1 text-xs leading-tight font-medium transition-transform duration-160 ease-out outline-none focus-visible:ring-2 active:scale-[0.97]",
              active
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground",
            )}
          >
            <span className="truncate">{c.label}</span>
            <span className="tabular-nums">{c.total}</span>
          </button>
        );
      })}
    </div>
  );
}
