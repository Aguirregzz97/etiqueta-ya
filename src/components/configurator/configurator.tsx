"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { OptionsPanel } from "./options-panel";
import { PreviewPanel } from "./preview-panel";
import { OrderDialog, PricePill, PriceSummary } from "./price-summary";
import { useConfigurator } from "./use-configurator";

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
}

export function Configurator({
  fx,
  showCosts = false,
  intro,
}: ConfiguratorProps) {
  const { state, dispatch, uploadFile, quote } = useConfigurator(fx.mxnPerUsd);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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

  const openCheckout = () => setCheckoutOpen(true);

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
          onCheckout={openCheckout}
        />
      </div>
      <div className="flex flex-col gap-4 lg:col-start-2">
        <OptionsPanel
          state={state}
          dispatch={dispatch}
          onFile={uploadFile}
          quote={quote}
        />
        <PriceSummary
          ref={cardRef}
          variant="card"
          className="lg:hidden"
          quote={quote}
          onCheckout={openCheckout}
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
      <OrderDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        config={state.config}
        asset={state.asset}
        quote={quote}
        fx={fx}
      />
    </div>
  );
}
