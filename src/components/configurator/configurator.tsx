"use client";

import { PreviewPanel } from "./preview-panel";
import { OptionsPanel } from "./options-panel";
import { PriceSummary } from "./price-summary";
import { useConfigurator } from "./use-configurator";

export function Configurator() {
  const { state, dispatch, uploadFile, price } = useConfigurator();

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:p-8">
      <PreviewPanel
        state={state}
        dispatch={dispatch}
        className="h-[45vh] lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]"
      />
      <div className="flex flex-col gap-6">
        <OptionsPanel state={state} dispatch={dispatch} onFile={uploadFile} />
        <PriceSummary
          className="sticky bottom-0 z-10 lg:bottom-4"
          config={state.config}
          asset={state.asset}
          price={price}
        />
      </div>
    </div>
  );
}
