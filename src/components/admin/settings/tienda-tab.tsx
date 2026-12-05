"use client";

import { PRODUCTS, variantPriceMxn } from "@/lib/catalog/products";
import type { Settings } from "@/lib/settings/schema";
import type { TabProps } from "./digital-tab";
import { NumberField, PriceExample, Section, sectionValid } from "./fields";

const SHEETS = PRODUCTS.find((p) => p.slug === "hojas-laser")!;
const PACK =
  SHEETS.variants.find((v) => v.laserFormatId === "30") ?? SHEETS.variants[0];

export function TiendaTab({
  saved,
  draft,
  setDraft,
  errors,
  disabled,
  mxnPerUsd,
}: TabProps) {
  const t = draft.tienda;
  const set = (patch: Partial<typeof t>) =>
    setDraft({ ...draft, tienda: { ...t, ...patch } });
  const price = (s: Settings) => variantPriceMxn(PACK, mxnPerUsd, s.tienda);
  return (
    <Section
      title="Precio"
      description="Utilidad y comisión aplican a los productos de la Tienda: hojas en blanco ahora; rollos, ribbons e impresoras cuando tengan precio. Las hojas en blanco cuestan lo mismo por hoja en todos los formatos."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Utilidad"
          unit="%"
          scale={100}
          step={0.5}
          value={t.utilidad}
          onChange={(v) => set({ utilidad: v })}
          error={errors["tienda.utilidad"]}
          disabled={disabled}
        />
        <NumberField
          label="Comisión"
          unit="%"
          scale={100}
          step={0.5}
          value={t.comision}
          onChange={(v) => set({ comision: v })}
          error={errors["tienda.comision"]}
          disabled={disabled}
        />
        <NumberField
          label="Hoja láser en blanco, costo por hoja"
          unit="USD"
          step={0.01}
          value={t.laserSheetUsd}
          onChange={(v) => set({ laserSheetUsd: v })}
          error={errors["tienda.laserSheetUsd"]}
          disabled={disabled}
        />
        <NumberField
          label="Hojas por paquete"
          unit="hojas"
          step={1}
          value={t.laserPackSheets}
          onChange={(v) => set({ laserPackSheets: v })}
          error={errors["tienda.laserPackSheets"]}
          disabled={disabled}
        />
      </div>
      <PriceExample
        testId="settings-example-tienda"
        text={
          saved.tienda.laserPackSheets === t.laserPackSheets
            ? `${SHEETS.name}, ${PACK.label}, paquete de ${t.laserPackSheets} hojas`
            : `${SHEETS.name}, ${PACK.label}, paquete de ${saved.tienda.laserPackSheets} → ${t.laserPackSheets} hojas`
        }
        before={price(saved)}
        after={sectionValid(errors, "tienda") ? price(draft) : null}
      />
    </Section>
  );
}
