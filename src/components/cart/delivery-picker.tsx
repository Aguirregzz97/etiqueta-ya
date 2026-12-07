"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import type { DeliveryDraft } from "@/lib/shipping/storage";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** "Entrega": pickup in Monterrey, or shipping priced from the postal code. */
export function DeliveryPicker({
  value,
  onChange,
  shippingMxn,
}: {
  value: DeliveryDraft;
  onChange: (next: DeliveryDraft) => void;
  /** Shipping price for the typed CP; null while it isn't a valid CP. */
  shippingMxn: number | null;
}) {
  const name = useId();
  const cpId = useId();
  const option = (
    method: DeliveryDraft["method"],
    title: string,
    note: string,
  ) => (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm",
        value.method === method && "border-foreground/40 bg-muted/40",
      )}
    >
      <input
        type="radio"
        name={name}
        className="mt-1"
        checked={value.method === method}
        onChange={() => onChange({ ...value, method })}
      />
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="text-muted-foreground block">{note}</span>
      </span>
    </label>
  );
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Entrega</legend>
      {option("pickup", "Recoger en Monterrey", "Gratis")}
      {option(
        "shipping",
        "Envío a domicilio",
        "A todo México. Tu dirección la pide el pago.",
      )}
      {value.method === "shipping" ? (
        <div className="space-y-1.5 pt-1">
          <label htmlFor={cpId} className="block text-sm font-medium">
            Código postal
          </label>
          <Input
            id={cpId}
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            placeholder="64000"
            value={value.postalCode}
            onChange={(e) =>
              onChange({
                ...value,
                postalCode: e.target.value.replace(/\D/g, "").slice(0, 5),
              })
            }
          />
          <p className="text-muted-foreground text-xs">
            {shippingMxn === null
              ? "Escribe tu código postal para calcular el envío."
              : `Envío: ${mxn.format(shippingMxn)}`}
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}
