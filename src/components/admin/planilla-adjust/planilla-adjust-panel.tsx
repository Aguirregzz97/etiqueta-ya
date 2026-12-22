"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Control } from "@/components/admin/sheet-adjust/sheet-adjust-panel";
import {
  digitalSheetSpec,
  layoutSheet,
  markKeepOutIn,
} from "@/lib/configurator/sheet-layout";
import { MARK } from "@/lib/print/frame";
import type { LabelConfig } from "@/lib/configurator/types";
import { bleedNearMarks, printLayout } from "@/lib/print/line-layout";
import {
  MAX_GAP_MM,
  bleedInOf,
  clampPlanilla,
  maxGapKeeping,
  withPlanilla,
  type PlanillaAdjust,
} from "@/lib/print/planilla-adjust";
import type { DigitalSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import { PlanillaPreview } from "./planilla-preview";

const count = (n: number) => n.toLocaleString("es-MX");
const mm = (v: number) =>
  `${v.toLocaleString("es-MX", { maximumFractionDigits: 2 })} mm`;
const plural = (n: number, one: string, many: string) =>
  `${count(n)} ${n === 1 ? one : many}`;

/**
 * The planilla correction's preview (one label or the planilla, cuts
 * dashed) beside its controls: the space between labels and the bleed, with
 * how many fit per planilla and the planillas to print. Shared by the order
 * page's "Ajustar planilla" and the configurator's test files.
 */
export function PlanillaAdjustPanel({
  src,
  status,
  config,
  digital,
  adjust,
  onChange,
  children,
}: {
  /** The design as an image; null draws placeholders. */
  src: string | null;
  /** A line under the preview ("Cargando diseño…"). */
  status?: string | null;
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn" | "labels">;
  /** The line's settings (frozen at checkout), before any correction. */
  digital: DigitalSettings;
  adjust: PlanillaAdjust;
  onChange: (adjust: PlanillaAdjust) => void;
  /** More under the controls (a note, a summary). */
  children?: ReactNode;
}) {
  const [view, setView] = useState<"sheet" | "label">("label");
  const original = printLayout(config, digital);
  const adjusted = withPlanilla(digital, adjust);
  const layout = printLayout(config, adjusted);
  const spec = digitalSheetSpec(adjusted, config.shape);
  const keepOutIn = markKeepOutIn(spec);
  // A label that fills the planilla keeps its spot even inside the zone
  // (`clearOfMarks`), so the caption mustn't say none enters.
  const intrudes =
    keepOutIn > 0 &&
    layoutSheet(config.widthIn, config.heightIn, spec).markGapIn +
      MARK.diameterMm / 2 / 25.4 <
      keepOutIn - 1e-9;
  const roomGap = maxGapKeeping(config, digital);
  // The one-click use of that room: the widest space and half of it to bleed.
  const room = clampPlanilla({ gapMm: roomGap, bleedMm: roomGap / 2 });
  const bleedIn = bleedInOf(adjust);
  const set = (next: PlanillaAdjust) => onChange(clampPlanilla(next));
  const fewer = layout.perSheet < original.perSheet;
  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="space-y-2">
        <div
          className="bg-muted inline-flex rounded-lg p-0.5 text-xs"
          role="group"
          aria-label="Vista"
        >
          {(
            [
              ["label", "Una etiqueta"],
              ["sheet", "Planilla"],
            ] as const
          ).map(([v, text]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium",
                view === v
                  ? "bg-background shadow-xs"
                  : "text-muted-foreground",
              )}
            >
              {text}
            </button>
          ))}
        </div>
        {layout.perSheet > 0 ? (
          <PlanillaPreview
            src={src}
            config={config}
            layout={layout}
            bleedIn={bleedIn}
            keepOutIn={keepOutIn}
            view={view}
          />
        ) : (
          <p className="text-destructive text-sm">
            Con esta separación no cabe ninguna etiqueta.
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          <span className="text-cut font-semibold">- - -</span> línea de corte.{" "}
          {keepOutIn > 0 ? (
            <>
              <span className="text-warning font-semibold">◌</span> zona libre
              junto a las marcas
              {intrudes
                ? ": la etiqueta llena la planilla y entra en ella, revisa que la cortadora lea las marcas."
                : " (ninguna etiqueta entra)."}{" "}
            </>
          ) : null}
          {status}
        </p>
      </div>

      <div className="space-y-4">
        <Control
          label="Separación entre etiquetas"
          value={adjust.gapMm}
          min={0}
          max={MAX_GAP_MM}
          onChange={(v) => set({ ...adjust, gapMm: v })}
          less={{ icon: <MinusIcon />, text: "Menos separación" }}
          more={{ icon: <PlusIcon />, text: "Más separación" }}
          testId="planilla-gap"
        />
        <Control
          label="Sangrado"
          value={adjust.bleedMm}
          min={0}
          max={adjust.gapMm / 2}
          onChange={(v) => set({ ...adjust, bleedMm: v })}
          less={{ icon: <MinusIcon />, text: "Menos sangrado" }}
          more={{ icon: <PlusIcon />, text: "Más sangrado" }}
          testId="planilla-bleed"
        />

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Por planilla</dt>
          <dd className="font-medium tabular-nums" data-testid="planilla-per">
            {count(layout.perSheet)}
            {layout.perSheet !== original.perSheet ? (
              <span className="text-muted-foreground font-normal">
                {" "}
                (antes {count(original.perSheet)})
              </span>
            ) : null}
          </dd>
          <dt className="text-muted-foreground">Imprime</dt>
          <dd
            className="font-medium tabular-nums"
            data-testid="planilla-sheets"
          >
            {plural(layout.sheets, "planilla", "planillas")}
            {layout.sheets !== original.sheets ? (
              <span className="text-muted-foreground font-normal">
                {" "}
                (antes {count(original.sheets)})
              </span>
            ) : null}
          </dd>
        </dl>

        {roomGap > digital.labelGapMm ? (
          <div className="bg-muted/50 space-y-1.5 rounded-lg p-3 text-xs">
            <p>
              Hay espacio libre: caben las mismas {count(original.perSheet)} con
              hasta <strong>{mm(roomGap)}</strong> de separación.
            </p>
            <button
              type="button"
              className="text-brand-ink font-medium hover:underline"
              onClick={() => set(room)}
              data-testid="planilla-use-room"
            >
              Usar {mm(room.gapMm)} y sangrado de {mm(room.bleedMm)}
            </button>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            La planilla no tiene espacio libre: más separación quita etiquetas.
          </p>
        )}

        {fewer && layout.perSheet > 0 ? (
          <p className="text-warning text-xs" role="status">
            Caben menos por planilla: se imprimen{" "}
            {plural(layout.sheets, "planilla", "planillas")} en vez de{" "}
            {count(original.sheets)}.
          </p>
        ) : null}
        {layout.perSheet > 0 && bleedNearMarks(layout, config, bleedIn) ? (
          <p className="text-warning text-xs">
            El sangrado llega a las marcas de registro: la cortadora podría no
            leerlas.
          </p>
        ) : null}
        <p className="text-muted-foreground text-xs">
          El sangrado no cambia el diseño: estira el color de sus orillas más
          allá del corte, hasta la mitad de la separación, para que un corte un
          poco movido no deje un hilo blanco. El archivo de corte sigue la nueva
          separación.
        </p>
        {children}
      </div>
    </div>
  );
}
