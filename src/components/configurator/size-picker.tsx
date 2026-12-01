"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SIZE_LIMITS_IN, SIZE_PRESETS_IN } from "@/lib/configurator/options";
import type { ConfiguratorAction } from "@/lib/configurator/state";
import type { LabelConfig, Unit } from "@/lib/configurator/types";
import {
  clampSizeIn,
  formatLength,
  fromUnit,
  toUnit,
} from "@/lib/configurator/units";
import { ChoiceGroup } from "./choice-group";

const display = (valueIn: number, unit: Unit) =>
  String(Number(toUnit(valueIn, unit).toFixed(2)));

const limitsText = (unit: Unit) =>
  `Medidas de ${formatLength(SIZE_LIMITS_IN.min, unit)} hasta ${formatLength(SIZE_LIMITS_IN.maxShort, unit)} × ${formatLength(SIZE_LIMITS_IN.maxLong, unit)} (área imprimible de la planilla).`;

interface SizeInputProps {
  id: string;
  label: string;
  valueIn: number;
  unit: Unit;
  onCommit: (text: string) => number | null;
}

function SizeInput({ id, label, valueIn, unit, onCommit }: SizeInputProps) {
  const [draft, setDraft] = useState(display(valueIn, unit));
  const commit = () => {
    const committed = onCommit(draft);
    setDraft(display(committed ?? valueIn, unit));
  };
  return (
    <div className="flex-1 space-y-1">
      <label htmlFor={id} className="text-xs font-medium">
        {label} ({unit})
      </label>
      <Input
        id={id}
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
    </div>
  );
}

interface SizePickerProps {
  config: LabelConfig;
  dispatch: React.Dispatch<ConfiguratorAction>;
}

export function SizePicker({ config, dispatch }: SizePickerProps) {
  const [hint, setHint] = useState<string | null>(null);
  const isCircle = config.shape === "circle";

  const commit = (field: "width" | "height", text: string): number | null => {
    const parsed = Number.parseFloat(text.replace(",", "."));
    if (!Number.isFinite(parsed)) return null;
    const valueIn = fromUnit(parsed, config.unit);
    if (isCircle) {
      const diameter = Math.min(
        Math.max(valueIn, SIZE_LIMITS_IN.min),
        SIZE_LIMITS_IN.maxShort,
      );
      setHint(diameter !== valueIn ? limitsText(config.unit) : null);
      dispatch(
        field === "width"
          ? { type: "setWidth", widthIn: diameter }
          : { type: "setHeight", heightIn: diameter },
      );
      return diameter;
    }
    const next =
      field === "width"
        ? clampSizeIn(valueIn, config.heightIn)
        : clampSizeIn(config.widthIn, valueIn);
    const value = field === "width" ? next.widthIn : next.heightIn;
    setHint(next.clamped ? limitsText(config.unit) : null);
    dispatch(
      field === "width"
        ? { type: "setWidth", widthIn: value }
        : { type: "setHeight", heightIn: value },
    );
    return value;
  };

  return (
    <fieldset className="space-y-3">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Tamaño
      </legend>
      <div className="flex gap-3">
        <SizeInput
          key={`w-${config.widthIn}-${config.unit}`}
          id="size-width"
          label={isCircle ? "Diámetro" : "Ancho"}
          valueIn={config.widthIn}
          unit={config.unit}
          onCommit={(text) => commit("width", text)}
        />
        {isCircle ? null : (
          <SizeInput
            key={`h-${config.heightIn}-${config.unit}`}
            id="size-height"
            label="Alto"
            valueIn={config.heightIn}
            unit={config.unit}
            onCommit={(text) => commit("height", text)}
          />
        )}
      </div>
      {hint ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">{hint}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {SIZE_PRESETS_IN.map((p) => (
          <Button
            key={`${p.widthIn}x${p.heightIn}`}
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => {
              setHint(null);
              dispatch({
                type: "setSize",
                widthIn: p.widthIn,
                heightIn: p.heightIn,
              });
            }}
          >
            {p.widthIn} × {p.heightIn} in
          </Button>
        ))}
      </div>
      <ChoiceGroup
        title="Unidad"
        options={[
          { id: "in" as const, label: "Pulgadas" },
          { id: "cm" as const, label: "Centímetros" },
        ]}
        value={config.unit}
        onChange={(unit) => dispatch({ type: "setUnit", unit })}
      />
      <p className="text-muted-foreground text-xs">{limitsText(config.unit)}</p>
    </fieldset>
  );
}
