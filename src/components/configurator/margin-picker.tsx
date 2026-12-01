"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { allowedMargins, marginLabel } from "@/lib/configurator/margin";
import { MARGIN_PRESETS_IN } from "@/lib/configurator/options";
import type { ConfiguratorAction } from "@/lib/configurator/state";
import type { LabelConfig } from "@/lib/configurator/types";

interface MarginPickerProps {
  config: LabelConfig;
  dispatch: React.Dispatch<ConfiguratorAction>;
}

export function MarginPicker({ config, dispatch }: MarginPickerProps) {
  const helpId = useId();
  const allowed = allowedMargins(config.widthIn, config.heightIn);
  const limited = allowed.length < MARGIN_PRESETS_IN.length;
  return (
    <fieldset className="space-y-2">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Margen
      </legend>
      <div
        role="group"
        aria-describedby={helpId}
        className="flex flex-wrap gap-2"
      >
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
      <p id={helpId} className="text-muted-foreground text-xs">
        Espacio sin imprimir entre tu diseño y la orilla de la etiqueta. El
        tamaño y el precio no cambian.
        {limited ? " Los márgenes mayores no caben en esta medida." : null}
      </p>
    </fieldset>
  );
}
