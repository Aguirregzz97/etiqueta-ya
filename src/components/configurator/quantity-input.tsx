"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseLabelCount } from "@/lib/configurator/label-count";
import { LABEL_PRESETS, MAX_LABELS } from "@/lib/configurator/options";
import type { Quote } from "@/lib/configurator/pricing";
import { MIN_SHEETS } from "@/lib/configurator/pricing-config";

const count = (n: number) => n.toLocaleString("es-MX");

interface QuantityInputProps {
  labels: number;
  quote: Quote;
  onChange: (labels: number) => void;
}

/** Render with `key={labels}` so the draft resets when the count changes elsewhere. */
export function QuantityInput({ labels, quote, onChange }: QuantityInputProps) {
  const [draft, setDraft] = useState(count(labels));
  const [overCap, setOverCap] = useState(false);
  const commit = () => {
    const parsed = parseLabelCount(draft);
    if (parsed !== null) {
      setOverCap(false);
      onChange(parsed);
      setDraft(count(parsed));
    } else {
      setOverCap(/^\d[\d, ]*$/.test(draft.trim()) && /[1-9]/.test(draft));
      setDraft(count(labels));
    }
  };

  return (
    <fieldset className="space-y-2">
      <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
        Cantidad
      </legend>
      <label htmlFor="labels-input" className="text-xs font-medium">
        ¿Cuántas etiquetas necesitas?
      </label>
      <Input
        id="labels-input"
        inputMode="numeric"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      {overCap ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Para más de {count(MAX_LABELS)} etiquetas, contáctanos para una
          cotización.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {LABEL_PRESETS.map((preset) => (
          <Button
            key={preset}
            type="button"
            size="xs"
            variant={preset === labels ? "secondary" : "ghost"}
            aria-pressed={preset === labels}
            onClick={() => onChange(preset)}
          >
            {count(preset)}
          </Button>
        ))}
      </div>
      <p
        className="text-muted-foreground text-xs"
        aria-live="polite"
        data-testid="quantity-summary"
      >
        {quote.fits ? (
          <>
            Recibes <strong>{count(quote.labelsDelivered)}</strong> etiquetas en{" "}
            <strong>{count(quote.sheets)}</strong> planillas ({quote.perSheet}{" "}
            por planilla).
            {quote.belowMinimum
              ? ` Pedido mínimo: ${MIN_SHEETS} planillas (${count(MIN_SHEETS * quote.perSheet)} etiquetas).`
              : null}
          </>
        ) : (
          "Tu etiqueta no cabe en la planilla; reduce el tamaño."
        )}
      </p>
    </fieldset>
  );
}
