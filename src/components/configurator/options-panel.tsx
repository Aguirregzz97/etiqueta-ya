"use client";

import {
  FINISHES,
  MATERIALS,
  QUANTITY_STEPS,
  SHAPES,
  findChoice,
} from "@/lib/configurator/options";
import { QUANTITY_DISCOUNTS } from "@/lib/configurator/pricing";
import type {
  ConfiguratorAction,
  ConfiguratorState,
} from "@/lib/configurator/state";
import { ChoiceGroup } from "./choice-group";
import { FileDrop } from "./file-drop";
import { SizePicker } from "./size-picker";

const QUANTITY_OPTIONS = QUANTITY_STEPS.map((q) => ({
  id: q,
  label: q.toLocaleString("es-MX"),
}));

interface OptionsPanelProps {
  state: ConfiguratorState;
  dispatch: React.Dispatch<ConfiguratorAction>;
  onFile: (file: File) => void;
}

export function OptionsPanel({ state, dispatch, onFile }: OptionsPanelProps) {
  const { config } = state;
  const discount = Math.round(QUANTITY_DISCOUNTS[config.quantity] * 100);

  return (
    <div className="space-y-7">
      <FileDrop
        asset={state.asset}
        fileError={state.fileError}
        loading={state.loadingFile}
        widthIn={config.widthIn}
        onFile={onFile}
      />
      <ChoiceGroup
        title="Material"
        options={MATERIALS}
        value={config.material}
        help={findChoice(MATERIALS, config.material).help}
        onChange={(material) => dispatch({ type: "setMaterial", material })}
      />
      <ChoiceGroup
        title="Acabado"
        options={FINISHES}
        value={config.finish}
        help={findChoice(FINISHES, config.finish).help}
        onChange={(finish) => dispatch({ type: "setFinish", finish })}
      />
      <ChoiceGroup
        title="Forma"
        options={SHAPES}
        value={config.shape}
        help={findChoice(SHAPES, config.shape).help}
        onChange={(shape) => dispatch({ type: "setShape", shape })}
      />
      <SizePicker config={config} dispatch={dispatch} />
      <ChoiceGroup
        title="Cantidad"
        options={QUANTITY_OPTIONS}
        value={config.quantity}
        help={
          discount > 0
            ? `Descuento por volumen: ${discount}%`
            : "Sin descuento por volumen."
        }
        onChange={(quantity) => dispatch({ type: "setQuantity", quantity })}
      />
    </div>
  );
}
