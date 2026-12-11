"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import {
  BOX_SIZES,
  SHIPPING_CARRIERS,
  type BoxSize,
  type ShippingCarrier,
  type ShippingSettings,
} from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import type { TabProps } from "./digital-tab";
import { NumberField, Section } from "./fields";

export const CARRIER_LABEL: Record<ShippingCarrier, string> = {
  estafeta: "Estafeta",
};

const BOX_LABEL: Record<BoxSize, { title: string; note: string }> = {
  small: { title: "Caja chica", note: "Hojas carta (impresas o en blanco)." },
  tabloid: {
    title: "Caja tabloide",
    note: "Planillas de etiquetas para productos y rollos.",
  },
  large: { title: "Caja grande", note: "Impresoras y pedidos pesados." },
};

const WEIGHTS: {
  key: keyof ShippingSettings["weights"];
  label: string;
}[] = [
  { key: "planillaG", label: "Planilla impresa (11 × 17 in)" },
  { key: "letterSheetG", label: "Hoja carta (impresa o en blanco)" },
  { key: "rollG", label: "Rollo térmico" },
  { key: "printerG", label: "Impresora" },
  { key: "ribbonG", label: "Ribbon" },
];

export function EnvioTab({ draft, setDraft, errors, disabled }: TabProps) {
  const e = draft.envio;
  const set = (patch: Partial<ShippingSettings>) =>
    setDraft({ ...draft, envio: { ...e, ...patch } });
  const setOrigin = (patch: Partial<ShippingSettings["origin"]>) =>
    set({ origin: { ...e.origin, ...patch } });
  const err = (path: string) => errors[`envio.${path}`];

  return (
    <div className="space-y-6">
      <Section
        title="Precio de envío"
        description="Al pagar, con la dirección del cliente, se cotiza en vivo con las paqueterías (Envia.com) y se ofrece Estándar y, si es más rápido, Express. Al precio de la paquetería se le suma el extra. Si no se puede cotizar, el cliente ve un error y no puede pagar el envío (puede recoger en Monterrey, gratis). Todo con IVA incluido."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Extra sobre la cotización (IVA incluido)"
            unit="MXN"
            step={1}
            value={e.extraMxn}
            onChange={(v) => set({ extraMxn: v })}
            error={err("extraMxn")}
            disabled={disabled}
            hint="Caja, empaque. 0 = el precio de la paquetería."
          />
        </div>
      </Section>

      <Section
        title="Paquetería"
        description={
          SHIPPING_CARRIERS.length === 1
            ? `Todos los envíos van con ${CARRIER_LABEL[SHIPPING_CARRIERS[0]]}: Estándar es su servicio terrestre y Express el de día siguiente. Así las recolecciones son de una sola paquetería.`
            : "Con cuáles cotizar. Se ofrece la más barata de cada tipo; el cliente no ve el nombre."
        }
      >
        <fieldset className="space-y-3">
          <legend className="sr-only">Paqueterías</legend>
          <div
            className={cn(
              "flex flex-wrap gap-x-6 gap-y-2",
              SHIPPING_CARRIERS.length === 1 && "hidden",
            )}
          >
            {SHIPPING_CARRIERS.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={e.carriers.includes(c)}
                  onChange={(ev) =>
                    set({
                      carriers: SHIPPING_CARRIERS.filter((x) =>
                        x === c ? ev.target.checked : e.carriers.includes(x),
                      ),
                    })
                  }
                />
                {CARRIER_LABEL[c]}
              </label>
            ))}
          </div>
          {err("carriers") ? (
            <p className="text-destructive text-xs">{err("carriers")}</p>
          ) : null}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              disabled={disabled}
              checked={e.branchDropOff}
              onChange={(ev) => set({ branchDropOff: ev.target.checked })}
            />
            <span>
              Llevamos los paquetes a la sucursal
              <span className="text-muted-foreground block text-xs">
                También cotiza servicios donde dejamos la caja en una sucursal
                (suelen ser más baratos). Siempre se entrega en el domicilio del
                cliente. Apagado: la paquetería recoge en el taller.
              </span>
            </span>
          </label>
        </fieldset>
      </Section>

      <Section
        title="Dirección de origen"
        description="El remitente de las guías y donde la paquetería recoge. Ciudad y estado salen del código postal. Para generar guías faltan nombre, teléfono, calle, número y colonia."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nombre de quien envía"
            value={e.origin.name}
            onChange={(v) => setOrigin({ name: v })}
            error={err("origin.name")}
            disabled={disabled}
          />
          <TextField
            label="Empresa"
            value={e.origin.company}
            onChange={(v) => setOrigin({ company: v })}
            error={err("origin.company")}
            disabled={disabled}
          />
          <TextField
            label="Teléfono (10 dígitos)"
            value={e.origin.phone}
            inputMode="tel"
            onChange={(v) =>
              setOrigin({ phone: v.replace(/\D/g, "").slice(0, 10) })
            }
            error={err("origin.phone")}
            disabled={disabled}
          />
          <TextField
            label="Correo"
            value={e.origin.email}
            inputMode="email"
            onChange={(v) => setOrigin({ email: v })}
            error={err("origin.email")}
            disabled={disabled}
          />
          <TextField
            label="Calle"
            value={e.origin.street}
            onChange={(v) => setOrigin({ street: v })}
            error={err("origin.street")}
            disabled={disabled}
          />
          <TextField
            label="Número"
            value={e.origin.number}
            onChange={(v) => setOrigin({ number: v })}
            error={err("origin.number")}
            disabled={disabled}
          />
          <TextField
            label="Colonia"
            value={e.origin.district}
            onChange={(v) => setOrigin({ district: v })}
            error={err("origin.district")}
            disabled={disabled}
          />
          <TextField
            label="Código postal"
            value={e.originPostalCode}
            inputMode="numeric"
            onChange={(v) =>
              set({ originPostalCode: v.replace(/\D/g, "").slice(0, 5) })
            }
            error={err("originPostalCode")}
            disabled={disabled}
          />
          <div className="sm:col-span-2">
            <TextField
              label="Referencias (opcional)"
              value={e.origin.reference}
              onChange={(v) => setOrigin({ reference: v })}
              error={err("origin.reference")}
              disabled={disabled}
              hint="Entre qué calles, color de la fachada… ayuda a la paquetería."
            />
          </div>
        </div>
      </Section>

      <Section
        title="Pesos"
        description="Peso aproximado de cada producto, para cotizar. Los paquetes de hojas en blanco pesan hojas × hoja carta."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WEIGHTS.map(({ key, label }) => (
            <NumberField
              key={key}
              label={label}
              unit="g"
              step={1}
              value={e.weights[key]}
              onChange={(v) => set({ weights: { ...e.weights, [key]: v } })}
              error={err(`weights.${key}`)}
              disabled={disabled}
            />
          ))}
        </div>
      </Section>

      <Section
        title="Cajas"
        description="El pedido va en la caja más chica donde caben sus productos y su peso; si pesa más que la grande, en varias grandes."
      >
        <div className="space-y-5">
          {BOX_SIZES.map((size) => {
            const b = e.boxes[size];
            const setBox = (patch: Partial<typeof b>) =>
              set({ boxes: { ...e.boxes, [size]: { ...b, ...patch } } });
            const boxErr = (k: string) => err(`boxes.${size}.${k}`);
            return (
              <div key={size} className="space-y-2">
                <div>
                  <p className="text-sm font-medium">{BOX_LABEL[size].title}</p>
                  <p className="text-muted-foreground text-xs">
                    {BOX_LABEL[size].note}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <NumberField
                    label="Largo"
                    unit="cm"
                    step={1}
                    value={b.lengthCm}
                    onChange={(v) => setBox({ lengthCm: v })}
                    error={boxErr("lengthCm")}
                    disabled={disabled}
                  />
                  <NumberField
                    label="Ancho"
                    unit="cm"
                    step={1}
                    value={b.widthCm}
                    onChange={(v) => setBox({ widthCm: v })}
                    error={boxErr("widthCm")}
                    disabled={disabled}
                  />
                  <NumberField
                    label="Alto"
                    unit="cm"
                    step={1}
                    value={b.heightCm}
                    onChange={(v) => setBox({ heightCm: v })}
                    error={boxErr("heightCm")}
                    disabled={disabled}
                  />
                  <NumberField
                    label="Hasta"
                    unit="kg"
                    step={0.5}
                    value={b.maxKg}
                    onChange={(v) => setBox({ maxKg: v })}
                    error={boxErr("maxKg")}
                    disabled={disabled}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  error,
  disabled,
  hint,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  disabled?: boolean;
  hint?: string;
  inputMode?: "text" | "numeric" | "tel" | "email";
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        inputMode={inputMode}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        className={cn(error && "border-destructive")}
        onChange={(ev) => onChange(ev.target.value)}
      />
      {error ? (
        <p className="text-destructive text-xs">{error}</p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}
