"use client";

import {
  DownloadIcon,
  RotateCcwIcon,
  ScissorsIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useDesignSrc } from "@/components/admin/sheet-adjust/sheet-versions";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignFormat } from "@/lib/design-file/types";
import { savePlanillaAdjustment } from "@/lib/print/adjustment-actions";
import { printLayout } from "@/lib/print/line-layout";
import {
  originalPlanilla,
  planillaAdjustText,
  samePlanilla,
  withPlanilla,
  type PlanillaAdjust,
  type PlanillaVersion,
} from "@/lib/print/planilla-adjust";
import { MAX_ADJUST_NOTE } from "@/lib/print/sheet-adjust";
import type { DigitalSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import { PlanillaAdjustPanel } from "./planilla-adjust-panel";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

type Config = Pick<LabelConfig, "shape" | "widthIn" | "heightIn" | "labels">;

/** "24 por planilla · 10 planillas" for a version. */
function layoutText(
  config: Config,
  digital: DigitalSettings,
  adjust: PlanillaAdjust,
) {
  const l = printLayout(config, withPlanilla(digital, adjust));
  return `${l.perSheet} por planilla · ${l.sheets} ${l.sheets === 1 ? "planilla" : "planillas"}`;
}

/**
 * A digital line's planilla and cut file, and their versions: Original,
 * then each saved correction (Ajuste 1, 2…), each with its own PDF and cut
 * file; the newest are the main buttons. "Ajustar planilla" makes the next.
 */
export function PlanillaVersions({
  orderId,
  position,
  pdfPath,
  pltPath,
  versions,
  config,
  digital,
  design,
}: {
  orderId: string;
  position: number;
  /** The original files' paths (`?ajuste=N` for the others). */
  pdfPath: string;
  pltPath: string;
  versions: PlanillaVersion[];
  config: Config;
  /** The line's settings as frozen at checkout. */
  digital: DigitalSettings;
  /** The customer's file, for the preview; null draws placeholders. */
  design: { id: string; fileName: string; format: DesignFormat } | null;
}) {
  const [open, setOpen] = useState(false);
  const original = originalPlanilla(digital);
  const newest = versions.at(-1) ?? null;
  const q = (v: number) => (v ? `?ajuste=${v}` : "");
  const rows = [
    {
      key: 0,
      title: "Original",
      detail: `${planillaAdjustText(original)} · ${layoutText(config, digital, original)}`,
    },
    ...versions.map((v) => ({
      key: v.version,
      title: `Ajuste ${v.version}`,
      detail: [
        `${planillaAdjustText(v)} · ${layoutText(config, digital, v)}`,
        v.note,
        [v.createdByName, dateFormat.format(new Date(v.createdAt))]
          .filter(Boolean)
          .join(", "),
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  ];
  const latest = newest?.version ?? 0;
  const suffix = newest ? ` · Ajuste ${newest.version}` : "";
  return (
    <div className="space-y-2.5" data-testid={`planilla-versions-${position}`}>
      <div className="flex flex-wrap gap-2">
        <a
          href={`${pdfPath}${q(latest)}`}
          className={cn(buttonVariants(), "shadow-xs")}
          data-testid="planilla-download-latest"
        >
          <DownloadIcon aria-hidden />
          Planilla (PDF){suffix}
        </a>
        <a
          href={`${pltPath}${q(latest)}`}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "border-brand/50 text-brand-ink hover:bg-brand/10 hover:text-brand-ink shadow-xs",
          )}
          data-testid="planilla-cut-latest"
        >
          <ScissorsIcon aria-hidden />
          Corte (PLT){suffix}
        </a>
        <Button
          variant="outline"
          className="border-brand/50 text-brand-ink hover:bg-brand/10 hover:text-brand-ink shadow-xs"
          onClick={() => setOpen(true)}
          data-testid="planilla-adjust-open"
        >
          <SlidersHorizontalIcon aria-hidden />
          Ajustar planilla
        </Button>
      </div>
      {versions.length > 0 ? (
        <ol className="space-y-1 text-xs" aria-label="Versiones de la planilla">
          {rows.map((row, i) => (
            <li
              key={row.key}
              className="flex items-start gap-2"
              data-testid={`planilla-version-${row.key}`}
            >
              <span
                aria-hidden
                className="text-muted-foreground w-3 shrink-0 text-center"
              >
                {i === 0 ? "•" : "→"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{row.title}</span>
                <span className="text-muted-foreground"> · {row.detail}</span>
              </span>
              <span className="flex shrink-0 gap-2">
                <a
                  href={`${pdfPath}${q(row.key)}`}
                  className="text-brand-ink font-medium hover:underline"
                  aria-label={`Descargar planilla de ${row.title}`}
                >
                  PDF
                </a>
                <a
                  href={`${pltPath}${q(row.key)}`}
                  className="text-brand-ink font-medium hover:underline"
                  aria-label={`Descargar corte de ${row.title}`}
                >
                  PLT
                </a>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {open ? (
        <AdjustDialog
          onClose={() => setOpen(false)}
          orderId={orderId}
          position={position}
          start={newest ?? original}
          original={original}
          next={latest + 1}
          config={config}
          digital={digital}
          design={design}
        />
      ) : null}
    </div>
  );
}

function AdjustDialog({
  onClose,
  orderId,
  position,
  start,
  original,
  next,
  config,
  digital,
  design,
}: {
  onClose: () => void;
  orderId: string;
  position: number;
  /** The newest version's values (the original's when none). */
  start: PlanillaAdjust;
  original: PlanillaAdjust;
  next: number;
  config: Config;
  digital: DigitalSettings;
  design: { id: string; fileName: string; format: DesignFormat } | null;
}) {
  const router = useRouter();
  const [adjust, setAdjust] = useState<PlanillaAdjust>({
    gapMm: start.gapMm,
    bleedMm: start.bleedMm,
  });
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startSaving] = useTransition();
  const preview = useDesignSrc(design);
  const fits = printLayout(config, withPlanilla(digital, adjust)).perSheet > 0;

  const save = () => {
    setError(null);
    startSaving(async () => {
      const result = await savePlanillaAdjustment({
        orderId,
        position,
        adjust,
        note: note.trim() || undefined,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // Its planilla and cut file become the main buttons.
      router.refresh();
      onClose();
    });
  };

  return (
    <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Ajustar planilla</DialogTitle>
          <DialogDescription>
            Cambia la separación entre etiquetas y el sangrado. Se guarda como{" "}
            <strong>Ajuste {next}</strong>, con su planilla y su archivo de
            corte; las versiones anteriores siguen disponibles.
          </DialogDescription>
        </DialogHeader>
        <PlanillaAdjustPanel
          src={preview.src}
          status={
            preview.state === "loading"
              ? "Cargando diseño…"
              : preview.state === "none" && design
                ? "Este diseño no tiene vista previa; el PDF sí lo coloca."
                : null
          }
          config={config}
          digital={digital}
          adjust={adjust}
          onChange={setAdjust}
        >
          <label className="block space-y-1">
            <span className="text-xs font-medium">Nota (opcional)</span>
            <Input
              value={note}
              maxLength={MAX_ADJUST_NOTE}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. el corte salió movido"
            />
          </label>
          <p className="text-sm">
            <span className="text-muted-foreground">Ajuste {next}: </span>
            <span className="font-medium" data-testid="planilla-summary">
              {planillaAdjustText(adjust)}
            </span>
          </p>
        </PlanillaAdjustPanel>
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => setAdjust(original)}
            disabled={pending || samePlanilla(adjust, original)}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Como el original
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button
              onClick={save}
              disabled={pending || !fits || samePlanilla(adjust, start)}
              data-testid="planilla-save"
            >
              {pending ? "Guardando…" : `Guardar ajuste ${next}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
