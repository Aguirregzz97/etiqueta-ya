"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseLabelCount } from "@/lib/configurator/label-count";
import { MAX_LABELS } from "@/lib/configurator/options";
import type { LaserQuote } from "@/lib/laser/pricing";
import { cn } from "@/lib/utils";

const count = (n: number) => n.toLocaleString("es-MX");
const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
/** Per-label prices: small labels cost about $0.10, so show a third decimal. */
const unitMxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

/**
 * Whole-sheet amounts, each with its price and price per label (the job
 * charge makes bigger orders cheaper per label), plus "Otra cantidad" for a
 * typed number of labels. Render with a key built from the format and the
 * request, so the typed draft resets when either changes elsewhere.
 */
export function LaserQuantity({
  requested,
  quote,
  presets,
  showPrices,
  custom: customPicked,
  onPickSheets,
  onPickCustom,
  onPickLabels,
}: {
  requested: number;
  quote: LaserQuote;
  /** Quotes for the quick sheet amounts, smallest first. */
  presets: LaserQuote[];
  /** Prices only once there's a design. */
  showPrices: boolean;
  /**
   * "Otra cantidad" was chosen. Kept by the parent so it survives this
   * component's remounts (a typed count that equals an option stays typed).
   */
  custom: boolean;
  onPickSheets: (sheets: number) => void;
  onPickCustom: () => void;
  onPickLabels: (labels: number) => void;
}) {
  const name = useId();
  const overCapId = useId();
  const minimumId = useId();
  const matching = presets.find((p) => p.labelsDelivered === requested);
  // A count no option matches (e.g. a reopened line) is a custom one too.
  const custom = customPicked || !matching;
  const [draft, setDraft] = useState(count(requested));
  const [dirty, setDirty] = useState(false);
  const [overCap, setOverCap] = useState(false);
  const minimumLabels = quote.minimumSheets * quote.perSheet;
  const showMinimum = custom && requested < minimumLabels;
  const selected = custom ? null : (matching ?? null);

  const commit = () => {
    const result = parseLabelCount(draft);
    setDirty(false);
    if (result.ok) {
      setOverCap(false);
      setDraft(count(result.value));
      // A bare focus and blur keeps the stored request.
      if (dirty) onPickLabels(result.value);
    } else {
      setOverCap(result.reason === "over-cap");
      setDraft(count(requested));
    }
  };

  const row =
    "has-[:focus-visible]:ring-ring/50 flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-3";
  const on = "border-primary bg-primary/5";

  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label={`Cantidad de hojas, ${quote.perSheet} etiquetas por hoja`}
        className="space-y-2"
        data-testid="laser-quantity-options"
      >
        {presets.map((p) => {
          const checked = selected?.sheets === p.sheets;
          return (
            <label
              key={p.sheets}
              className={cn(row, checked ? on : "hover:bg-muted/50")}
              data-testid={`laser-sheets-${p.sheets}`}
            >
              <input
                type="radio"
                name={name}
                className="accent-primary size-4 shrink-0"
                checked={checked}
                onChange={() => onPickSheets(p.sheets)}
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {count(p.sheets)} hojas
                </span>
                <span className="text-muted-foreground block text-xs">
                  {count(p.labelsDelivered)} etiquetas
                </span>
              </span>
              {showPrices ? (
                <span className="text-right tabular-nums">
                  <span className="block font-medium">
                    {mxn.format(p.total)}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {unitMxn.format(p.unitPrice)} c/u
                  </span>
                </span>
              ) : null}
            </label>
          );
        })}
        <label
          className={cn(row, custom ? on : "hover:bg-muted/50")}
          data-testid="laser-sheets-custom"
        >
          <input
            type="radio"
            name={name}
            className="accent-primary size-4 shrink-0"
            checked={custom}
            onChange={() => {
              onPickCustom();
              setDraft(count(requested));
            }}
          />
          <span className="font-medium">Otra cantidad</span>
        </label>
      </div>

      {custom ? (
        <div className="space-y-2 pt-1">
          <label htmlFor="laser-labels-input" className="text-xs font-medium">
            ¿Cuántas etiquetas necesitas?
          </label>
          <Input
            id="laser-labels-input"
            aria-label="Cantidad de etiquetas"
            aria-describedby={
              [overCap ? overCapId : null, showMinimum ? minimumId : null]
                .filter(Boolean)
                .join(" ") || undefined
            }
            inputMode="numeric"
            className="tabular-nums"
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
              className="text-xs text-amber-700 dark:text-amber-400"
            >
              Para más de {count(MAX_LABELS)} etiquetas, contáctanos para una
              cotización.
            </p>
          ) : null}
          {showMinimum ? (
            <p
              id={minimumId}
              className="text-xs text-amber-700 dark:text-amber-400"
              data-testid="laser-minimum"
            >
              Mínimo {count(quote.minimumSheets)} hojas ({count(minimumLabels)}{" "}
              etiquetas)
            </p>
          ) : null}
          <p
            className="text-muted-foreground text-xs"
            aria-live="polite"
            data-testid="laser-quantity-summary"
          >
            Te entregamos <strong>{count(quote.labelsDelivered)}</strong>{" "}
            etiquetas en <strong>{count(quote.sheets)}</strong> hojas
          </p>
        </div>
      ) : null}
    </div>
  );
}
