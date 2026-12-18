"use client";

import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FitMode } from "@/lib/laser/fit";
import type { LaserFormat } from "@/lib/laser/formats";
import {
  ADJUST_STEP_MM,
  MAX_BLEED_MM,
  MAX_OFFSET_MM,
  touchingLabelsText,
  type SheetAdjust,
} from "@/lib/print/sheet-adjust";
import { cn } from "@/lib/utils";
import { AdjustedSheet } from "./adjusted-sheet";

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(v * 100) / 100));

/**
 * The sheet correction's preview (one label or the sheet, die cuts dashed)
 * beside its controls: move right/left, down/up, and the bleed. Shared by
 * the order page's "Ajustar impresión" and the designers' test files.
 */
export function SheetAdjustPanel({
  src,
  status,
  format,
  fit,
  adjust,
  onChange,
  children,
}: {
  /** The design as an image; null draws placeholders. */
  src: string | null;
  /** A line under the preview ("Cargando diseño…"). */
  status?: string | null;
  format: LaserFormat;
  fit: FitMode;
  adjust: SheetAdjust;
  onChange: (adjust: SheetAdjust) => void;
  /** More under the controls (a note, a summary). */
  children?: ReactNode;
}) {
  const [view, setView] = useState<"sheet" | "label">("label");
  const set = (key: keyof SheetAdjust, value: number) =>
    onChange({
      ...adjust,
      [key]:
        key === "bleedMm"
          ? clamp(value, 0, MAX_BLEED_MM)
          : clamp(value, -MAX_OFFSET_MM, MAX_OFFSET_MM),
    });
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
              ["sheet", "Hoja"],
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
        <AdjustedSheet
          src={src}
          format={format}
          fit={fit}
          adjust={adjust}
          view={view}
        />
        <p className="text-muted-foreground text-xs">
          <span className="text-cut font-semibold">- - -</span> corte de la hoja
          (no se mueve). {status}
        </p>
      </div>

      <div className="space-y-4">
        <Control
          label="Horizontal"
          value={adjust.offsetXMm}
          min={-MAX_OFFSET_MM}
          max={MAX_OFFSET_MM}
          onChange={(v) => set("offsetXMm", v)}
          less={{ icon: <ArrowLeftIcon />, text: "Mover a la izquierda" }}
          more={{ icon: <ArrowRightIcon />, text: "Mover a la derecha" }}
          testId="adjust-x"
        />
        <Control
          label="Vertical"
          value={adjust.offsetYMm}
          min={-MAX_OFFSET_MM}
          max={MAX_OFFSET_MM}
          onChange={(v) => set("offsetYMm", v)}
          less={{ icon: <ArrowUpIcon />, text: "Mover hacia arriba" }}
          more={{ icon: <ArrowDownIcon />, text: "Mover hacia abajo" }}
          testId="adjust-y"
        />
        <Control
          label="Sangrado"
          value={adjust.bleedMm}
          min={0}
          max={MAX_BLEED_MM}
          onChange={(v) => set("bleedMm", v)}
          less={{ icon: <MinusIcon />, text: "Menos sangrado" }}
          more={{ icon: <PlusIcon />, text: "Más sangrado" }}
          testId="adjust-bleed"
        />
        <p className="text-muted-foreground text-xs">
          Si salió corrida a la derecha, muévela a la izquierda la misma medida.
          El sangrado no cambia el diseño: estira el color de sus orillas más
          allá del corte (solo donde el diseño llega al corte) para que no quede
          un hilo blanco.
        </p>
        {touchingLabelsText(format) ? (
          <p
            className="text-muted-foreground text-xs"
            data-testid="adjust-touching"
          >
            {touchingLabelsText(format)}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}

/** One measure: a button each way and the value in mm, editable (also the planilla panel). */
export function Control({
  label,
  value,
  min,
  max,
  onChange,
  less,
  more,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  less: { icon: ReactNode; text: string };
  more: { icon: ReactNode; text: string };
  testId: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium">{label}</p>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="icon"
          aria-label={less.text}
          title={less.text}
          disabled={value <= min}
          onClick={() => onChange(value - ADJUST_STEP_MM)}
        >
          {less.icon}
        </Button>
        <div className="relative w-24">
          <Input
            inputMode="decimal"
            aria-label={`${label} en milímetros`}
            className="pr-9 text-right tabular-nums"
            value={draft ?? String(value)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              const v = Number((draft ?? "").replace(",", "."));
              if (draft !== null && Number.isFinite(v)) onChange(v);
              setDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            data-testid={testId}
          />
          <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs">
            mm
          </span>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={more.text}
          title={more.text}
          disabled={value >= max}
          onClick={() => onChange(value + ADJUST_STEP_MM)}
        >
          {more.icon}
        </Button>
      </div>
    </div>
  );
}
