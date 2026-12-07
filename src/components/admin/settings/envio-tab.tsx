"use client";

import type { TabProps } from "./digital-tab";
import { NumberField, Section } from "./fields";

export function EnvioTab({ draft, setDraft, errors, disabled }: TabProps) {
  const e = draft.envio;
  return (
    <Section
      title="Envío"
      description="Precio del envío a domicilio a cualquier parte de México, con IVA incluido. Lo paga el cliente junto con su pedido; recoger en Monterrey es gratis."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Precio de envío (IVA incluido)"
          unit="MXN"
          step={1}
          value={e.flatMxn}
          onChange={(v) => setDraft({ ...draft, envio: { flatMxn: v } })}
          error={errors["envio.flatMxn"]}
          disabled={disabled}
        />
      </div>
    </Section>
  );
}
