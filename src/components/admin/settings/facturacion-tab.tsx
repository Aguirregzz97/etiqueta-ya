"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import {
  INVOICE_LINE_KINDS,
  type InvoiceLineKind,
  type InvoicingSettings,
} from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import type { TabProps } from "./digital-tab";
import { TextField } from "./envio-tab";
import { Section } from "./fields";

const LINE_LABEL: Record<InvoiceLineKind, string> = {
  "digital-label": "Etiquetas para productos (digital)",
  "laser-label": "Etiquetas en hoja carta (láser)",
  "hojas-laser": "Hojas láser en blanco",
  "rollos-termicos": "Rollos térmicos",
  ribbons: "Ribbons",
  impresoras: "Impresoras",
  software: "Software",
  envio: "Envío",
};

export function FacturacionTab({
  draft,
  setDraft,
  errors,
  disabled,
}: TabProps) {
  const f = draft.facturacion;
  const set = (patch: Partial<InvoicingSettings>) =>
    setDraft({ ...draft, facturacion: { ...f, ...patch } });
  const setKey = (
    kind: InvoiceLineKind,
    patch: Partial<InvoicingSettings["keys"][InvoiceLineKind]>,
  ) => set({ keys: { ...f.keys, [kind]: { ...f.keys[kind], ...patch } } });
  const err = (path: string) => errors[`facturacion.${path}`];
  const monthId = useId();

  return (
    <div className="space-y-6">
      <Section
        title="Factura global"
        description="Al cerrar cada mes, se emite desde Facturación la factura global a público en general: los pedidos entregados sin factura propia. El panel avisa cuando falta una. Antes del mes que elijas, la sigue haciendo tu contador, para que ninguna venta se declare dos veces."
      >
        <div className="max-w-xs space-y-1.5">
          <label htmlFor={monthId} className="block text-sm font-medium">
            El panel la emite desde
          </label>
          <Input
            id={monthId}
            type="month"
            value={f.globalFrom}
            disabled={disabled}
            aria-invalid={err("globalFrom") ? true : undefined}
            className={cn(err("globalFrom") && "border-destructive")}
            onChange={(e) => set({ globalFrom: e.target.value })}
            data-testid="settings-global-from"
          />
          <p
            className={cn(
              "text-xs",
              err("globalFrom") ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {err("globalFrom") ??
              (f.globalFrom
                ? "Bórralo para que la vuelva a hacer tu contador."
                : "Vacío: el panel no emite la global.")}
          </p>
        </div>
      </Section>

      <Section
        title="Claves del SAT"
        description="Cada concepto de la factura lleva la clave de producto o servicio y la clave de unidad del catálogo del SAT. Confírmalas con tu contador."
      >
        <div className="divide-y">
          {INVOICE_LINE_KINDS.map((kind) => (
            <div
              key={kind}
              className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_9rem_6rem] sm:items-start"
            >
              <p className="pt-2 text-sm font-medium">{LINE_LABEL[kind]}</p>
              <TextField
                label="Producto/servicio"
                value={f.keys[kind].product}
                inputMode="numeric"
                disabled={disabled}
                error={err(`keys.${kind}.product`)}
                onChange={(v) =>
                  setKey(kind, { product: v.replace(/\D/g, "") })
                }
              />
              <TextField
                label="Unidad"
                value={f.keys[kind].unit}
                disabled={disabled}
                error={err(`keys.${kind}.unit`)}
                onChange={(v) => setKey(kind, { unit: v.toUpperCase() })}
              />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
