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
  const t = draft.tienda.hojasLaser;
  const set = (patch: Partial<typeof t>) =>
    setDraft({
      ...draft,
      tienda: { ...draft.tienda, hojasLaser: { ...t, ...patch } },
    });
  const savedPack = saved.tienda.hojasLaser.packSheets;
  const price = (s: Settings) => variantPriceMxn(PACK, mxnPerUsd, s.tienda);
  return (
    <Section
      title={SHEETS.name}
      description="Cada producto de la Tienda tiene su propia utilidad y comisión. Las hojas en blanco cuestan lo mismo por hoja en todos los formatos."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Utilidad"
          unit="%"
          scale={100}
          step={0.5}
          value={t.utilidad}
          onChange={(v) => set({ utilidad: v })}
          error={errors["tienda.hojasLaser.utilidad"]}
          disabled={disabled}
        />
        <NumberField
          label="Comisión"
          unit="%"
          scale={100}
          step={0.5}
          value={t.comision}
          onChange={(v) => set({ comision: v })}
          error={errors["tienda.hojasLaser.comision"]}
          disabled={disabled}
        />
        <NumberField
          label="Costo por hoja"
          unit="USD"
          step={0.01}
          value={t.sheetUsd}
          onChange={(v) => set({ sheetUsd: v })}
          error={errors["tienda.hojasLaser.sheetUsd"]}
          disabled={disabled}
        />
        <NumberField
          label="Hojas por paquete"
          unit="hojas"
          step={1}
          value={t.packSheets}
          onChange={(v) => set({ packSheets: v })}
          error={errors["tienda.hojasLaser.packSheets"]}
          disabled={disabled}
        />
      </div>
      <PriceExample
        testId="settings-example-tienda"
        text={
          savedPack === t.packSheets
            ? `${SHEETS.name}, ${PACK.label}, paquete de ${t.packSheets} hojas`
            : `${SHEETS.name}, ${PACK.label}, paquete de ${savedPack} → ${t.packSheets} hojas`
        }
        before={price(saved)}
        after={sectionValid(errors, "tienda") ? price(draft) : null}
      />
    </Section>
  );
}
