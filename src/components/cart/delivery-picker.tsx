"use client";

import { useId } from "react";
import type { DeliveryDraft } from "@/lib/shipping/storage";
import { cn } from "@/lib/utils";

/** "Entrega": pickup in Monterrey, or shipping (priced with the address when paying). */
export function DeliveryPicker({
  value,
  onChange,
}: {
  value: DeliveryDraft;
  onChange: (next: DeliveryDraft) => void;
}) {
  const name = useId();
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
        onChange={() => onChange({ method })}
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
        "A todo México. El costo se calcula con tu dirección al pagar: estándar o express.",
      )}
    </fieldset>
  );
}
