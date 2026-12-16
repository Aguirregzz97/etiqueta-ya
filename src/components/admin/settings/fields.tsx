"use client";

import { ArrowRightIcon } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function toShown(value: number, scale: number): number {
  return Number((value * scale).toFixed(6));
}

/** A number input that edits `value` (stored) shown as `value * scale` with a unit. */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  scale = 1,
  step = 0.01,
  error,
  disabled,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit: string;
  scale?: number;
  step?: number;
  error?: string;
  disabled?: boolean;
  hint?: string;
}) {
  const id = useId();
  const shown = toShown(value, scale);
  const [text, setText] = useState(String(shown));
  const [lastShown, setLastShown] = useState(shown);
  // The stored value changed from outside (discard, restore, a new version).
  if (shown !== lastShown) {
    setLastShown(shown);
    setText(String(shown));
  }
  // The line under the field: its own hint, or for inches (stored to the
  // owner's millimetre measurements, e.g. 0.551185) the same in mm, from
  // what the field shows; the value itself isn't rounded.
  const note =
    hint ??
    (unit === "in"
      ? `= ${(shown * 25.4).toLocaleString("es-MX", { maximumFractionDigits: 1 })} mm`
      : null);
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          disabled={disabled}
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error ? `${id}-error` : note ? `${id}-hint` : undefined
          }
          // A blank or partial entry ("", "-") leaves the stored value alone;
          // on blur the field shows the stored value again.
          onBlur={() => setText(String(shown))}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== "" && Number.isFinite(n)) {
              // Our own edit: keep the typed text ("0.", "1.0").
              setLastShown(toShown(n / scale, scale));
              onChange(n / scale);
            }
          }}
          // Room for the unit, whatever its length ("in", "planillas").
          style={{ paddingRight: `calc(${unit.length}ch + 1.25rem)` }}
          className={cn("tabular-nums", error && "border-destructive")}
        />
        <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm">
          {unit}
        </span>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs">
          {error}
        </p>
      ) : note ? (
        <p
          id={`${id}-hint`}
          className="text-muted-foreground text-xs tabular-nums"
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-card space-y-5 rounded-2xl border p-4 shadow-xs sm:p-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description ? (
          <p className="text-muted-foreground text-sm text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/**
 * True when no validation error belongs to this section. Previews and prices
 * only run on valid values: a negative gap can loop the sheet layout forever
 * and rates of 100% or more divide by zero.
 */
export function sectionValid(
  errors: Record<string, string>,
  section: "digital" | "laser" | "tienda" | "avisos" | "envio" | "facturacion",
): boolean {
  return !Object.keys(errors).some(
    (k) => k === section || k.startsWith(`${section}.`),
  );
}

const mxnFmt = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** "Ejemplo: … $X → $Y" comparing the saved and the edited price. */
export function PriceExample({
  testId,
  text,
  before,
  after,
}: {
  testId: string;
  text: string;
  before: number | null;
  after: number | null;
}) {
  const changed = before !== after;
  return (
    <p
      data-testid={testId}
      className="bg-muted/50 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-4 py-3 text-sm"
    >
      <span className="text-muted-foreground min-w-0 flex-1 basis-56">
        Ejemplo: {text}:{" "}
      </span>
      <span className="flex items-center gap-2">
        <span
          className={cn(
            "tabular-nums",
            changed ? "text-muted-foreground line-through" : "font-semibold",
          )}
        >
          {before === null ? "—" : mxnFmt.format(before)}
        </span>
        {changed ? (
          <>
            <ArrowRightIcon
              aria-label="→"
              className="text-muted-foreground size-4"
            />
            <strong className="tabular-nums">
              {after === null ? "—" : mxnFmt.format(after)}
            </strong>
          </>
        ) : null}
      </span>
    </p>
  );
}
