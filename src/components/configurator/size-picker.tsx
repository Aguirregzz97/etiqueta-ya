"use client";

import { PiggyBankIcon, RotateCcwIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SIZE_LIMITS_IN, sizePresetsFor } from "@/lib/configurator/options";
import type { CheaperSize } from "@/lib/configurator/planilla-tips";
import type { ConfiguratorAction } from "@/lib/configurator/state";
import type { LabelConfig, Unit } from "@/lib/configurator/types";
import {
  clampSizeIn,
  formatLength,
  formatSizeInput,
  fromUnit,
} from "@/lib/configurator/units";
import { ChoiceGroup } from "./choice-group";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** Accepts "3.5" and "3,5"; NaN when the text is not a number. */
const parseSize = (text: string) => Number.parseFloat(text.replace(",", "."));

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
  const [draft, setDraft] = useState(formatSizeInput(valueIn, unit));
  const commit = () => {
    // The same number as shown ("40.37", "40,37", "40.370") is not an edit:
    // re-saving the rounded display value would drift or clamp the size.
    if (parseSize(draft) === parseSize(formatSizeInput(valueIn, unit))) {
      setDraft(formatSizeInput(valueIn, unit));
      return;
    }
    const committed = onCommit(draft);
    setDraft(formatSizeInput(committed ?? valueIn, unit));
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
  /** The size that fits the uploaded design; null without one. */
  designSize: { widthIn: number; heightIn: number } | null;
  dispatch: React.Dispatch<ConfiguratorAction>;
  /** A slightly smaller size that costs less; null: none (or no design). */
  cheaper: CheaperSize | null;
  /** Labels per planilla at the current size. */
  perSheet: number;
}

export function SizePicker({
  config,
  designSize,
  dispatch,
  cheaper,
  perSheet,
}: SizePickerProps) {
  const [hint, setHint] = useState<string | null>(null);
  const isCircle = config.shape === "circle";
  const presets = sizePresetsFor(config.shape);

  const commit = (field: "width" | "height", text: string): number | null => {
    const parsed = parseSize(text);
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
      <legend className="mb-2 text-sm font-medium">Tamaño</legend>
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
      {designSize &&
      (Math.abs(designSize.widthIn - config.widthIn) > 0.001 ||
        Math.abs(designSize.heightIn - config.heightIn) > 0.001) ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          data-testid="reset-design-size"
          onClick={() => {
            setHint(null);
            dispatch({ type: "resetToDesignSize" });
          }}
        >
          <RotateCcwIcon data-icon="inline-start" />
          Usar el tamaño de mi diseño (
          {isCircle
            ? formatLength(designSize.widthIn, config.unit)
            : `${formatLength(designSize.widthIn, config.unit)} × ${formatLength(designSize.heightIn, config.unit)}`}
          )
        </Button>
      ) : null}
      {hint ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">{hint}</p>
      ) : null}
      {cheaper ? (
        <div
          className="bg-success-soft space-y-2 rounded-lg p-3 text-sm"
          data-testid="cheaper-size"
        >
          <p className="text-pretty">
            <PiggyBankIcon
              className="text-success mr-1.5 inline size-4 align-[-3px]"
              aria-hidden
            />
            Con{" "}
            <strong>
              {isCircle
                ? `Ø ${formatLength(cheaper.widthIn, config.unit)}`
                : `${formatLength(cheaper.widthIn, config.unit)} × ${formatLength(cheaper.heightIn, config.unit)}`}
            </strong>{" "}
            caben {cheaper.perSheet} por planilla en lugar de {perSheet}: pagas{" "}
            <strong>{mxn.format(cheaper.saving)} menos</strong>.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => {
              setHint(null);
              dispatch({
                type: "setSize",
                widthIn: cheaper.widthIn,
                heightIn: cheaper.heightIn,
              });
            }}
          >
            Usar{" "}
            {isCircle
              ? `Ø ${formatLength(cheaper.widthIn, config.unit)}`
              : `${formatLength(cheaper.widthIn, config.unit)} × ${formatLength(cheaper.heightIn, config.unit)}`}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => {
          // Sizes typed in cm come back with float noise (5.08 cm → 2.0000000000000004 in).
          const active =
            Math.abs(p.widthIn - config.widthIn) < 0.001 &&
            Math.abs(p.heightIn - config.heightIn) < 0.001;
          return (
            <Button
              key={`${p.widthIn}x${p.heightIn}`}
              type="button"
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              onClick={() => {
                setHint(null);
                dispatch({
                  type: "setSize",
                  widthIn: p.widthIn,
                  heightIn: p.heightIn,
                });
              }}
            >
              {isCircle
                ? `Ø ${p.widthIn} in`
                : `${p.widthIn} × ${p.heightIn} in`}
            </Button>
          );
        })}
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
