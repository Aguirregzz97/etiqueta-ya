"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AddFeedback,
  type AddFeedbackState,
} from "@/components/cart/add-feedback";
import { CART_MESSAGES, useCart } from "@/components/cart/cart-provider";
import { cn } from "@/lib/utils";
import { MAX_LINES } from "@/lib/cart/types";
import type { DesignFileRef } from "@/lib/cart/kinds/digital-label";
import { uploadDesignFile } from "@/lib/design-files/upload";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { OptionsPanel } from "./options-panel";
import { PreviewPanel } from "./preview-panel";
import { PricePill, PriceSummary } from "./price-summary";
import { useConfigurator } from "./use-configurator";
import { useEditLine } from "./use-edit-line";

// Loaded only when costs are shown, so customers' bundles never carry it.
const CostBreakdown = dynamic(() =>
  import("./cost-breakdown").then((m) => m.CostBreakdown),
);

interface ConfiguratorProps {
  fx: ExchangeRate;
  /** Internal cost breakdown; the page sets it only when ENV=local. */
  showCosts?: boolean;
  /** Page heading: above the preview on phones, atop the options on desktop. */
  intro?: React.ReactNode;
  /** Cart line to reopen for editing (from ?editar=). */
  editLineId?: string;
}

export function Configurator({
  fx,
  showCosts = false,
  intro,
  editLineId,
}: ConfiguratorProps) {
  const { state, dispatch, uploadFile, quote, file, restore } = useConfigurator(
    fx.mxnPerUsd,
  );
  const edit = useEditLine(editLineId, restore);
  const router = useRouter();
  const { add, replace, items, status } = useCart();
  const [uploadLabel, setBusyLabel] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AddFeedbackState>({ kind: "idle" });

  // The options stay locked while an edited design loads, too.
  const busyLabel =
    uploadLabel ?? (edit.status === "loading" ? "Cargando tu diseño…" : null);
  const busy = busyLabel !== null;
  const editing = edit.status === "ready";

  const addToCart = async () => {
    const asset = state.asset;
    if (!asset || !file) {
      setFeedback({
        kind: "error",
        message: "Sube tu diseño para agregarlo al carrito.",
      });
      return;
    }
    // Check the add can succeed before uploading, so no blob is orphaned.
    if (status !== "ready" || (!editing && items.length >= MAX_LINES)) {
      setFeedback({
        kind: "error",
        message:
          status !== "ready" ? CART_MESSAGES.loading : CART_MESSAGES.full,
      });
      return;
    }
    setFeedback({ kind: "idle" });
    setBusyLabel("Subiendo diseño…");
    try {
      const designFileId =
        edit.status === "ready" && file === edit.file
          ? edit.designFileId
          : await uploadDesignFile(file, asset, (pct) =>
              setBusyLabel(`Subiendo diseño… ${Math.round(pct)}%`),
            );
      const design: DesignFileRef = {
        designFileId,
        fileName: asset.fileName,
        format: asset.format,
      };
      const input = {
        kind: "digital-label" as const,
        config: { ...state.config, design },
        quantity: 1,
      };
      const result =
        edit.status === "ready"
          ? await replace(edit.lineId, input)
          : await add(input);
      if (result.ok && edit.status === "ready") {
        router.push("/carrito");
        return;
      }
      setFeedback(
        result.ok
          ? { kind: "added" }
          : { kind: "error", message: result.message },
      );
    } catch {
      setFeedback({
        kind: "error",
        message: "No pudimos subir tu diseño. Intenta de nuevo.",
      });
    } finally {
      setBusyLabel(null);
    }
  };
  const cardRef = useRef<HTMLDivElement>(null);
  // Start "in view" so the pill doesn't flash before the observer reports.
  const [cardInView, setCardInView] = useState(true);

  // Phones: the pill shows the total until the price card is (nearly) fully
  // on screen, so the total is never out of sight in both places at once.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCardInView(entry.intersectionRatio >= 0.9),
      { threshold: [0, 0.9] },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:gap-8 lg:p-8">
      {intro ? <div className="lg:col-start-2">{intro}</div> : null}
      <div className="flex flex-col lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[calc(100svh-var(--header-h)-4rem)] lg:overflow-hidden lg:rounded-2xl lg:border">
        <PreviewPanel
          state={state}
          dispatch={dispatch}
          layout={quote.layout}
          className="h-[45vh] lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0"
        />
        <PriceSummary
          variant="bar"
          className="hidden border-t lg:flex"
          quote={quote}
          onAdd={() => void addToCart()}
          busyLabel={busyLabel}
          actionLabel={editing ? "Actualizar carrito" : undefined}
          disabled={status === "loading"}
          footer={<AddFeedback state={feedback} />}
        />
      </div>
      <div className="flex flex-col gap-4 lg:col-start-2">
        {edit.status === "loading" ? (
          <p role="status" className="text-muted-foreground text-sm">
            Cargando tu diseño…
          </p>
        ) : null}
        {edit.status === "ready" ? (
          <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
            <span>Editando un producto de tu carrito</span>
            <Link
              href="/carrito"
              className="font-medium underline underline-offset-4"
            >
              Cancelar
            </Link>
          </div>
        ) : null}
        {edit.status === "missing" ? (
          <div role="status" className="rounded-lg border px-3 py-2 text-sm">
            No encontramos este diseño en tu carrito.{" "}
            <Link
              href="/etiquetas-digitales"
              className="font-medium underline underline-offset-4"
            >
              Empezar un diseño nuevo
            </Link>
          </div>
        ) : null}
        {/* Options can't change while the design uploads: the cart line
            would no longer match what the customer sees. */}
        <fieldset
          disabled={busy}
          className={cn("min-w-0 transition-opacity", busy && "opacity-60")}
        >
          <OptionsPanel
            state={state}
            dispatch={dispatch}
            onFile={(file) => {
              if (!busy) uploadFile(file);
            }}
            quote={quote}
          />
        </fieldset>
        <PriceSummary
          ref={cardRef}
          variant="card"
          className="lg:hidden"
          quote={quote}
          onAdd={() => void addToCart()}
          busyLabel={busyLabel}
          actionLabel={editing ? "Actualizar carrito" : undefined}
          disabled={status === "loading"}
          footer={<AddFeedback state={feedback} />}
        />
        {showCosts ? (
          <CostBreakdown config={state.config} quote={quote} fx={fx} />
        ) : null}
      </div>
      <PricePill
        className="lg:hidden"
        quote={quote}
        visible={!cardInView}
        onClick={() =>
          cardRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          })
        }
      />
    </div>
  );
}
