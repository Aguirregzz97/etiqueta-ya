"use client";

import {
  LAMINATES,
  MATERIALS,
  SHAPES,
  findChoice,
} from "@/lib/configurator/options";
import type { Quote } from "@/lib/configurator/pricing";
import type {
  ConfiguratorAction,
  ConfiguratorState,
} from "@/lib/configurator/state";
import { ChoiceGroup } from "./choice-group";
import { FileDrop } from "./file-drop";
import { MarginPicker } from "./margin-picker";
import { QuantityInput } from "./quantity-input";
import { SizePicker } from "./size-picker";
import { StepCard } from "./step-card";

interface OptionsPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  onFile: (file: File) => void;
  quote: Quote;
}

export function OptionsPanel({
  state,
  dispatch,
  onFile,
  quote,
}: OptionsPanelProps) {
  const { config } = state;

  return (
    <div className="space-y-4">
      <StepCard step={1} title="Tu diseño">
        <FileDrop
          asset={state.asset}
          fileError={state.fileError}
          loading={state.loadingFile}
          widthIn={config.widthIn}
          heightIn={config.heightIn}
          marginIn={config.marginIn}
          onFile={onFile}
        />
      </StepCard>
      <StepCard step={2} title="Material y acabado">
        <ChoiceGroup
          title="Material"
          options={MATERIALS}
          value={config.material}
          help={findChoice(MATERIALS, config.material).help}
          onChange={(material) => dispatch({ type: "setMaterial", material })}
        />
        <ChoiceGroup
          title="Laminado"
          options={LAMINATES}
          value={config.laminate}
          help={findChoice(LAMINATES, config.laminate).help}
          onChange={(laminate) => dispatch({ type: "setLaminate", laminate })}
        />
      </StepCard>
      <StepCard step={3} title="Forma y tamaño">
        <ChoiceGroup
          title="Forma"
          options={SHAPES}
          value={config.shape}
          help={findChoice(SHAPES, config.shape).help}
          onChange={(shape) => dispatch({ type: "setShape", shape })}
        />
        <SizePicker config={config} dispatch={dispatch} />
        <MarginPicker config={config} dispatch={dispatch} />
      </StepCard>
      <StepCard step={4} title="Cantidad">
        <QuantityInput
          key={`${config.labels}-${quote.perSheet}`}
          requested={config.labels}
          quote={quote}
          onChange={(labels) => dispatch({ type: "setLabels", labels })}
        />
      </StepCard>
    </div>
  );
}
