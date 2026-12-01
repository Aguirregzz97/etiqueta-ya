"use client";

import type { ExchangeRate } from "@/lib/fx/banxico";
import { OptionsPanel } from "./options-panel";
import { PreviewPanel } from "./preview-panel";
import { PriceSummary } from "./price-summary";
import { useConfigurator } from "./use-configurator";

export function Configurator({ fx }: { fx: ExchangeRate }) {
  const { state, dispatch, uploadFile, quote } = useConfigurator(fx.mxnPerUsd);

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:p-8">
      <PreviewPanel
        state={state}
        dispatch={dispatch}
        layout={quote.layout}
        className="h-[45vh] lg:sticky lg:top-8 lg:h-[calc(100svh-4rem-3.6rem)]"
      />
      <div className="flex flex-col gap-6">
        <OptionsPanel
          state={state}
          dispatch={dispatch}
          onFile={uploadFile}
          quote={quote}
        />
        <PriceSummary
          className="sticky bottom-0 z-10 lg:bottom-4"
          config={state.config}
          asset={state.asset}
          quote={quote}
          fx={fx}
        />
      </div>
    </div>
  );
}
