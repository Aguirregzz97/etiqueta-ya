"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseLabelCount } from "@/lib/configurator/label-count";
import { MAX_LABELS } from "@/lib/configurator/options";
import type { Quote } from "@/lib/configurator/pricing";
import {
  effectiveLabels,
  labelPresets,
  minLabels,
} from "@/lib/configurator/quantity";

const count = (n: number) => n.toLocaleString("es-MX");

interface QuantityInputProps {
  /** The customer's own number; the order uses at least the sheet minimum. */
  requested: number;
  quote: Quote;
  /** Labels per planilla the registration-mark keep-out costs. */
  lostToMarks: number;
  onChange: (labels: number) => void;
}

/**
 * Render with a key built from the request and the per-sheet count, so the
 * draft resets when either changes elsewhere.
 */
export function QuantityInput({
  requested,
  quote,
  lostToMarks,
  onChange,
}: QuantityInputProps) {
  const minimum = minLabels(quote.perSheet, quote.minimumSheets);
  const effective = effectiveLabels(
    requested,
    quote.perSheet,
    quote.minimumSheets,
  );
  const [draft, setDraft] = useState(count(effective));
  const [overCap, setOverCap] = useState(false);
  const [dirty, setDirty] = useState(false);
  const overCapId = useId();
  const minimumId = useId();

  const showMinimum = quote.fits && requested < minimum;

  const commit = () => {
    const result = parseLabelCount(draft);
    if (result.ok) {
      setOverCap(false);
      // Only a draft the customer edited replaces the stored request, so a
      // bare focus and blur keeps it (even when they retype the shown minimum).
      if (dirty) onChange(result.value);
      setDirty(false);
      setDraft(count(Math.max(result.value, minimum)));
    } else {
      setOverCap(result.reason === "over-cap");
      setDirty(false);
      setDraft(count(effective));
    }
  };

  return (
    <fieldset className="space-y-2">
      {/* The step card's heading shows "Cantidad"; the legend stays for screen readers. */}
      <legend className="sr-only">Cantidad</legend>
      <label htmlFor="labels-input" className="text-xs font-medium">
        ¿Cuántas etiquetas necesitas?
      </label>
      <Input
        id="labels-input"
        aria-describedby={
          [overCap ? overCapId : null, showMinimum ? minimumId : null]
            .filter(Boolean)
            .join(" ") || undefined
        }
        inputMode="numeric"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setDirty(true);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      {overCap ? (
        <p
          id={overCapId}
          className="text-xs text-amber-600 dark:text-amber-400"
        >
          Para más de {count(MAX_LABELS)} etiquetas, contáctanos para una
          cotización.
        </p>
      ) : null}
      {showMinimum ? (
        <p
          id={minimumId}
          className="text-xs text-amber-600 dark:text-amber-400"
          data-testid="quantity-minimum"
        >
          Mínimo para esta medida: {quote.minimumSheets} planillas (
          {count(minimum)} etiquetas).
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {labelPresets(quote.perSheet, quote.minimumSheets).map((preset) => (
          <Button
            key={preset}
            type="button"
            size="sm"
            variant={preset === effective ? "default" : "outline"}
            className="tabular-nums"
            aria-pressed={preset === effective}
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
          </>
        ) : (
          "Tu etiqueta no cabe en la planilla; reduce el tamaño."
        )}
      </p>
      {quote.fits && lostToMarks > 0 ? (
        <p
          className="text-muted-foreground text-xs text-pretty"
          data-testid="lost-to-marks"
        >
          Dejamos libres las esquinas donde la cortadora lee sus marcas, para
          que corte exacto: por eso caben {quote.perSheet} en lugar de{" "}
          {quote.perSheet + lostToMarks}.
        </p>
      ) : null}
    </fieldset>
  );
}
