"use client";

import { Button } from "@/components/ui/button";
import { allowedMargins } from "@/lib/configurator/margin";
import { MARGIN_PRESETS_IN } from "@/lib/configurator/options";
import type { ConfiguratorAction } from "@/lib/configurator/state";
import type { LabelConfig, Unit } from "@/lib/configurator/types";
import { formatLength } from "@/lib/configurator/units";

const FRACTIONS = new Map<number, string>([
  [1 / 16, "1/16"],
  [1 / 8, "1/8"],
  [1 / 4, "1/4"],
]);

function marginLabel(marginIn: number, unit: Unit): string {
  if (marginIn === 0) return "Sin margen";
  return unit === "in"
    ? `${FRACTIONS.get(marginIn) ?? marginIn} in`
    : formatLength(marginIn, "cm");
}

interface MarginPickerProps {
  config: LabelConfig;
  dispatch: React.Dispatch<ConfiguratorAction>;
}

export function MarginPicker({ config, dispatch }: MarginPickerProps) {
  const allowed = allowedMargins(config.widthIn, config.heightIn);
  return (
    <fieldset className="space-y-2">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Margen
      </legend>
      <div className="flex flex-wrap gap-2">
        {MARGIN_PRESETS_IN.map((m) => {
          const selected = m === config.marginIn;
          return (
            <Button
              key={m}
              type="button"
              size="sm"
              variant={selected ? "default" : "outline"}
              aria-pressed={selected}
              disabled={!allowed.includes(m)}
              onClick={() => dispatch({ type: "setMargin", marginIn: m })}
            >
              {marginLabel(m, config.unit)}
            </Button>
          );
        })}
      </div>
      <p className="text-muted-foreground text-xs">
        Espacio sin imprimir entre tu diseño y la orilla de la etiqueta. El
        tamaño y el precio no cambian.
      </p>
    </fieldset>
  );
}
