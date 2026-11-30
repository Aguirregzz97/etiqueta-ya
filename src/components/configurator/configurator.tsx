"use client";

import { OptionsPanel } from "./options-panel";
import { useConfigurator } from "./use-configurator";

export function Configurator() {
  const { state, dispatch, uploadFile } = useConfigurator();

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:p-8">
      <div className="bg-muted/30 h-[45vh] rounded-xl border lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]" />
      <div className="flex flex-col gap-6">
        <OptionsPanel state={state} dispatch={dispatch} onFile={uploadFile} />
      </div>
    </div>
  );
}
