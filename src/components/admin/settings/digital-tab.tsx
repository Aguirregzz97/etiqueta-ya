"use client";

import { SheetPreview } from "@/components/configurator/sheet-preview";
import { DEFAULT_CONFIG } from "@/lib/configurator/options";
import { quoteOrder } from "@/lib/configurator/pricing";
import { digitalSheetSpec, layoutSheet } from "@/lib/configurator/sheet-layout";
import type { LabelConfig } from "@/lib/configurator/types";
import type { Settings } from "@/lib/settings/schema";
import { NumberField, PriceExample, Section, sectionValid } from "./fields";

export interface TabProps {
  saved: Settings;
  draft: Settings;
  setDraft: (s: Settings) => void;
  errors: Record<string, string>;
  disabled: boolean;
  mxnPerUsd: number;
}

const EXAMPLE: LabelConfig = {
  ...DEFAULT_CONFIG,
  material: "bopp-white",
  laminate: "matte",
  shape: "rectangle",
  widthIn: 3,
  heightIn: 2,
  labels: 1000,
};

export function DigitalTab({
  saved,
  draft,
  setDraft,
  errors,
  disabled,
  mxnPerUsd,
}: TabProps) {
  const d = draft.digital;
  const set = (patch: Partial<typeof d>) =>
    setDraft({ ...draft, digital: { ...d, ...patch } });
  const price = (s: Settings) => {
    const q = quoteOrder(EXAMPLE, mxnPerUsd, s.digital);
    return q.fits ? q.total : null;
  };
  // Invalid values keep the saved preview (see sectionValid).
  const valid = sectionValid(errors, "digital");
  const layout = layoutSheet(
    EXAMPLE.widthIn,
    EXAMPLE.heightIn,
    digitalSheetSpec(valid ? d : saved.digital, EXAMPLE.shape),
  );
  return (
    <div className="space-y-6">
      <Section
        title="Precio"
        description="Utilidad y comisión son porcentajes del precio de venta de las planillas, como en el cotizador. El cargo por trabajo se cobra una vez por pedido de cada diseño, tal cual (más IVA)."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Utilidad"
            unit="%"
            scale={100}
            step={0.5}
            value={d.utilidad}
            onChange={(v) => set({ utilidad: v })}
            error={errors["digital.utilidad"]}
            disabled={disabled}
          />
          <NumberField
            label="Comisión"
            unit="%"
            scale={100}
            step={0.5}
            value={d.comision}
            onChange={(v) => set({ comision: v })}
            error={errors["digital.comision"]}
            disabled={disabled}
          />
          <NumberField
            label="Cargo por trabajo"
            unit="MXN"
            step={10}
            value={d.fixedMxn}
            onChange={(v) => set({ fixedMxn: v })}
            error={errors["digital.fixedMxn"]}
            disabled={disabled}
          />
          <NumberField
            label="Sin cargo por trabajo desde"
            unit="MXN"
            step={100}
            value={d.waiveFixedFromMxn}
            onChange={(v) => set({ waiveFixedFromMxn: v })}
            error={errors["digital.waiveFixedFromMxn"]}
            disabled={disabled}
            hint={
              "Si las etiquetas de un producto suman esto o más (antes de IVA), no se cobra el cargo por trabajo. 0 = siempre se cobra."
            }
          />
          <NumberField
            label="Pedido mínimo"
            unit="planillas"
            step={1}
            value={d.minSheets}
            onChange={(v) => set({ minSheets: v })}
            error={errors["digital.minSheets"]}
            disabled={disabled}
          />
        </div>
        <PriceExample
          testId="settings-example-digital"
          text="1,000 etiquetas de 3 × 2″, BOPP blanco, laminado mate"
          before={price(saved)}
          after={valid ? price(draft) : null}
        />
      </Section>
      <Section
        title="Planilla"
        description="Hoja tabloide de 11 × 17″. El margen es el borde sin imprimir; la separación es el espacio entre etiquetas."
      >
        <div className="grid gap-6 md:grid-cols-[1fr_13rem]">
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <NumberField
              label="Margen izquierda/derecha"
              unit="in"
              step={0.01}
              value={d.sheetMarginXIn}
              onChange={(v) => set({ sheetMarginXIn: v })}
              error={errors["digital.sheetMarginXIn"]}
              disabled={disabled}
            />
            <NumberField
              label="Margen arriba/abajo"
              unit="in"
              step={0.01}
              value={d.sheetMarginYIn}
              onChange={(v) => set({ sheetMarginYIn: v })}
              error={errors["digital.sheetMarginYIn"]}
              disabled={disabled}
            />
            <NumberField
              label="Separación entre etiquetas"
              unit="mm"
              step={0.5}
              value={d.labelGapMm}
              onChange={(v) => set({ labelGapMm: v })}
              error={errors["digital.labelGapMm"]}
              disabled={disabled}
            />
            <NumberField
              label="Sangrado (archivo de impresión)"
              unit="mm"
              step={0.1}
              value={d.bleedMm}
              onChange={(v) => set({ bleedMm: v })}
              error={errors["digital.bleedMm"]}
              disabled={disabled}
              hint="Cuánto se extiende el diseño más allá del corte. Máximo la mitad de la separación."
            />
            <NumberField
              label="Espacio libre junto a las marcas"
              unit="mm"
              step={0.5}
              value={d.markClearanceMm}
              onChange={(v) => set({ markClearanceMm: v })}
              error={errors["digital.markClearanceMm"]}
              disabled={disabled}
              hint="Mínimo de papel blanco entre cada marca de registro y cualquier tinta (con sangrado), para que la cortadora no confunda un diseño oscuro con la marca. Una etiqueta más cerca se quita de la planilla. 0 = sin límite."
            />
          </div>
          <figure className="bg-muted/40 mx-auto w-full max-w-52 space-y-2 rounded-xl p-3 md:max-w-none">
            <div className="h-64 md:h-72">
              <SheetPreview
                config={EXAMPLE}
                asset={null}
                layout={layout}
                showGuides
              />
            </div>
            <figcaption className="text-muted-foreground text-center text-xs">
              {layout.perSheet} etiquetas de 3 × 2″ por planilla
            </figcaption>
          </figure>
        </div>
      </Section>
    </div>
  );
}
