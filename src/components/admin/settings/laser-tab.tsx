"use client";

import { SheetArt } from "@/components/laser/label-preview";
import {
  LASER_FORMATS,
  formatSize,
  leftoverMarginsIn,
  runsOffSheet,
  laserFormats,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { quoteLaserLabels } from "@/lib/laser/pricing";
import type {
  LaserLayout,
  SheetPricing,
  Settings,
} from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import type { TabProps } from "./digital-tab";
import { NumberField, PriceExample, Section, sectionValid } from "./fields";

/** What a side has left; "se sale" in red when the labels run off it. */
function Leftover({ inches }: { inches: number }) {
  if (runsOffSheet(inches)) {
    return <span className="text-destructive font-medium">se sale</span>;
  }
  return <span>{Number(Math.max(0, inches).toFixed(4))}″</span>;
}

const PRINTS = [
  { key: "bw", label: "Blanco y negro" },
  { key: "color", label: "A color" },
] as const;

const FIELDS: { key: keyof LaserLayout; label: string }[] = [
  { key: "marginTopIn", label: "Margen superior" },
  { key: "marginLeftIn", label: "Margen izquierdo" },
  { key: "gapXIn", label: "Entre columnas" },
  { key: "gapYIn", label: "Entre filas" },
];

export function LaserTab({
  saved,
  draft,
  setDraft,
  errors,
  disabled,
  mxnPerUsd,
}: TabProps) {
  const l = draft.laser;
  const setRates = (
    patch: Partial<
      Pick<
        typeof l,
        "utilidad" | "comision" | "minSheets" | "waiveFixedFromMxn"
      >
    >,
  ) => setDraft({ ...draft, laser: { ...l, ...patch } });
  const setPrint = (print: "bw" | "color", patch: Partial<SheetPricing>) =>
    setDraft({
      ...draft,
      laser: { ...l, [print]: { ...l[print], ...patch } },
    });
  const setLayout = (id: LaserFormatId, key: keyof LaserLayout, v: number) =>
    setDraft({
      ...draft,
      laser: {
        ...l,
        formats: { ...l.formats, [id]: { ...l.formats[id], [key]: v } },
      },
    });
  const price = (s: Settings, print: "bw" | "color", labels: number) =>
    quoteLaserLabels({ formatId: "30", print, labels }, mxnPerUsd, s.laser)
      .total;
  // Invalid values keep the saved preview (see sectionValid).
  const valid = sectionValid(errors, "laser");
  const formats = laserFormats(valid ? l : saved.laser);
  return (
    <div className="space-y-6">
      <Section
        title="Precio"
        description="Un costo por hoja, igual en todos los formatos, más un cargo por trabajo que se cobra una vez por pedido de cada diseño. Utilidad y comisión son porcentajes del precio de las hojas; el cargo por trabajo se cobra tal cual (más IVA)."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Utilidad"
            unit="%"
            scale={100}
            step={0.5}
            value={l.utilidad}
            onChange={(v) => setRates({ utilidad: v })}
            error={errors["laser.utilidad"]}
            disabled={disabled}
          />
          <NumberField
            label="Comisión"
            unit="%"
            scale={100}
            step={0.5}
            value={l.comision}
            onChange={(v) => setRates({ comision: v })}
            error={errors["laser.comision"]}
            disabled={disabled}
          />
          <NumberField
            label="Pedido mínimo"
            unit="hojas"
            step={1}
            value={l.minSheets}
            onChange={(v) => setRates({ minSheets: v })}
            error={errors["laser.minSheets"]}
            disabled={disabled}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {PRINTS.map(({ key, label }) => (
            <fieldset
              key={key}
              className="space-y-3 rounded-xl border p-4"
              data-testid={`laser-pricing-${key}`}
            >
              <legend className="px-1 text-sm font-medium">{label}</legend>
              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  label="Costo por hoja"
                  unit="USD"
                  step={0.01}
                  value={l[key].sheetUsd}
                  onChange={(v) => setPrint(key, { sheetUsd: v })}
                  error={errors[`laser.${key}.sheetUsd`]}
                  disabled={disabled}
                />
                <NumberField
                  label="Cargo por trabajo"
                  unit="MXN"
                  step={10}
                  value={l[key].fixedMxn}
                  onChange={(v) => setPrint(key, { fixedMxn: v })}
                  error={errors[`laser.${key}.fixedMxn`]}
                  disabled={disabled}
                />
              </div>
            </fieldset>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Sin cargo por trabajo desde"
            unit="MXN"
            step={100}
            value={l.waiveFixedFromMxn}
            onChange={(v) => setRates({ waiveFixedFromMxn: v })}
            error={errors["laser.waiveFixedFromMxn"]}
            disabled={disabled}
            hint={
              "Si las etiquetas de un producto suman esto o más (antes de IVA), no se cobra el cargo por trabajo (blanco y negro y a color). 0 = siempre se cobra."
            }
          />
        </div>
        <PriceExample
          testId="settings-example-laser"
          text="300 etiquetas de 30 por hoja, blanco y negro"
          before={price(saved, "bw", 300)}
          after={valid ? price(draft, "bw", 300) : null}
        />
        <PriceExample
          testId="settings-example-laser-color"
          text="3,000 etiquetas de 30 por hoja, a color"
          before={price(saved, "color", 3000)}
          after={valid ? price(draft, "color", 3000) : null}
        />
      </Section>
      <Section
        title="Formatos"
        description="Medidas de la hoja carta del proveedor, en pulgadas. Pones el margen de arriba y el de la izquierda; el de abajo y el de la derecha es lo que sobra."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          {LASER_FORMATS.map((f) => {
            const resolved = formats.find((x) => x.id === f.id)!;
            const left = leftoverMarginsIn({ ...f, ...l.formats[f.id] });
            const hasError = FIELDS.some(
              ({ key }) => errors[`laser.formats.${f.id}.${key}`],
            );
            return (
              <div
                key={f.id}
                className={cn(
                  "flex flex-col gap-4 rounded-xl border p-4 sm:flex-row",
                  hasError && "border-destructive",
                )}
                data-testid={`laser-layout-${f.id}`}
              >
                <div className="bg-muted/40 flex shrink-0 justify-center rounded-lg p-2 sm:self-start">
                  <SheetArt
                    asset={null}
                    format={resolved}
                    fit="contain"
                    testId={null}
                    className="mx-0 h-36 w-auto max-w-none"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-3">
                  <p className="text-sm">
                    <strong>{f.perSheet} por hoja</strong>
                    <span className="text-muted-foreground">
                      {" "}
                      · {f.name} · {formatSize(f.labelWidthIn, f.labelHeightIn)}
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {FIELDS.map(({ key, label }) => (
                      <NumberField
                        key={key}
                        label={label}
                        unit="in"
                        step={0.0625}
                        value={l.formats[f.id][key]}
                        onChange={(v) => setLayout(f.id, key, v)}
                        error={errors[`laser.formats.${f.id}.${key}`]}
                        disabled={disabled}
                      />
                    ))}
                  </div>
                  <p
                    className="text-muted-foreground text-xs tabular-nums"
                    data-testid={`laser-leftover-${f.id}`}
                  >
                    Sobra abajo <Leftover inches={left.bottom} /> · a la derecha{" "}
                    <Leftover inches={left.right} />
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
