"use client";

import {
  AlertTriangleIcon,
  DownloadIcon,
  ExternalLinkIcon,
  InfoIcon,
  Loader2Icon,
  PrinterIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSession } from "@/lib/auth/client";
import { isStaffRole } from "@/lib/design-files/access";
import type { LabelConfig } from "@/lib/configurator/types";
import type { FitMode } from "@/lib/laser/fit";
import type { LaserFormat } from "@/lib/laser/formats";
import type { PrintNotice } from "@/lib/print/facts";
import { printLayout } from "@/lib/print/line-layout";
import {
  originalPlanilla,
  planillaAdjustText,
  samePlanilla,
  withPlanilla,
  type PlanillaAdjust,
} from "@/lib/print/planilla-adjust";
import type { SampleFile } from "@/lib/print/sample";
import { SampleError } from "@/lib/print/sample-facts";
import {
  NO_ADJUST,
  adjustText,
  isNoAdjust,
  type SheetAdjust,
} from "@/lib/print/sheet-adjust";
import type { DigitalSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";

// Staff only: kept out of the designers' bundle until the dialog shows it.
const PlanillaAdjustPanel = dynamic(
  () =>
    import("@/components/admin/planilla-adjust/planilla-adjust-panel").then(
      (m) => m.PlanillaAdjustPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <p className="text-muted-foreground text-xs">Cargando ajuste…</p>
    ),
  },
);
const SheetAdjustPanel = dynamic(
  () =>
    import("@/components/admin/sheet-adjust/sheet-adjust-panel").then(
      (m) => m.SheetAdjustPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <p className="text-muted-foreground text-xs">Cargando ajuste…</p>
    ),
  },
);

/** True for signed-in shop staff (staff or owner). */
export function useIsStaff(): boolean {
  const { data } = useSession();
  return isStaffRole((data?.user as { role?: unknown } | undefined)?.role);
}

/** The staff-only button beside "Agregar al carrito". */
export function PrintSampleButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <Button
      type="button"
      size="lg"
      variant="outline"
      disabled={disabled}
      onClick={onClick}
      data-testid="print-sample"
    >
      <PrinterIcon data-icon="inline-start" />
      Archivos de impresión
    </Button>
  );
}

interface Ready {
  file: SampleFile;
  url: string;
}

type Step =
  | { kind: "confirm" }
  | { kind: "working" }
  | { kind: "ready"; files: Ready[] }
  | { kind: "error"; message: string };

const NOTICE_ICON = {
  info: InfoIcon,
  warn: AlertTriangleIcon,
  error: AlertTriangleIcon,
} as const;

interface PrintSampleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The design as the preview shows it; null when it can't be drawn. */
  designSrc: string | null;
  fileName: string;
  /**
   * The confirm step's rows; a function gets the planilla correction, so
   * its counts and bleed follow the panel.
   */
  facts:
    | { label: string; value: string }[]
    | ((planilla: PlanillaAdjust | null) => { label: string; value: string }[]);
  notices: PrintNotice[];
  /**
   * Builds the files from the form's current values and the correction:
   * the laser sheet's (`adjust`) or the planilla's (`planilla`, null when
   * the dialog has no planilla panel).
   */
  generate: (
    adjust: SheetAdjust,
    planilla: PlanillaAdjust | null,
  ) => Promise<SampleFile[]>;
  /**
   * Laser sheets: offer "Ajustar impresión" (move and bleed, as on an
   * order) to test a printer's correction before an order needs it.
   */
  adjustable?: { format: LaserFormat; fit: FitMode };
  /**
   * Digital labels: offer "Ajustar planilla" (space between labels and
   * bleed, as on an order) with today's settings.
   */
  planillaAdjustable?: {
    config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn" | "labels">;
    digital: DigitalSettings;
  };
}

/**
 * Staff only: confirm the design, measures and label data, then build the
 * print files in the browser to view and download. Nothing is stored.
 */
export function PrintSampleDialog({
  open,
  onOpenChange,
  designSrc,
  fileName,
  facts,
  notices,
  generate,
  adjustable,
  planillaAdjustable,
}: PrintSampleDialogProps) {
  const [step, setStep] = useState<Step>({ kind: "confirm" });
  // Kept while the page is open, so staff can print, tweak and print again.
  const [adjust, setAdjust] = useState<SheetAdjust>(NO_ADJUST);
  // A planilla correction kept as a change from today's settings: null
  // follows them (and the form) until staff move a control.
  const [planillaChange, setPlanillaChange] = useState<PlanillaAdjust | null>(
    null,
  );
  const planillaOriginal = planillaAdjustable
    ? originalPlanilla(planillaAdjustable.digital)
    : null;
  const planilla = planillaChange ?? planillaOriginal;
  const rows = typeof facts === "function" ? facts(planilla) : facts;
  // A correction kept from an earlier size may fit nothing now: say so.
  const shown =
    planillaAdjustable &&
    planilla &&
    printLayout(
      planillaAdjustable.config,
      withPlanilla(planillaAdjustable.digital, planilla),
    ).perSheet === 0 &&
    !notices.some((n) => n.tone === "error")
      ? [
          ...notices,
          {
            tone: "error" as const,
            text: "Con la separación del ajuste no cabe ninguna etiqueta: bájala o vuelve al original.",
          },
        ]
      : notices;
  const blocked = shown.some((n) => n.tone === "error");

  // Each run has an id; closing the dialog bumps it, so files that finish
  // after it closed (from the form's old values) are dropped.
  const runId = useRef(0);
  useEffect(() => {
    if (!open) runId.current++;
  }, [open]);
  // Reopening always starts at the confirm step.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setStep({ kind: "confirm" });
  }

  // Object URLs live until new files replace them or the page leaves, so a
  // PDF opened in a new tab can still be saved or printed.
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const live = urls;
    return () => live.current.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const run = async () => {
    const id = ++runId.current;
    setStep({ kind: "working" });
    try {
      const files = await generate(adjustable ? adjust : NO_ADJUST, planilla);
      if (id !== runId.current) return;
      const ready = files.map((file) => ({
        file,
        url: URL.createObjectURL(
          new Blob(
            [
              typeof file.data === "string"
                ? file.data
                : new Uint8Array(file.data),
            ],
            { type: file.type },
          ),
        ),
      }));
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = ready.map((f) => f.url);
      setStep({ kind: "ready", files: ready });
    } catch (error) {
      if (id !== runId.current) return;
      console.error("print sample failed:", error);
      setStep({
        kind: "error",
        message:
          error instanceof SampleError
            ? error.message
            : "No pudimos generar los archivos. Intenta de nuevo.",
      });
    }
  };

  const pdf =
    step.kind === "ready"
      ? step.files.find((f) => f.file.type === "application/pdf")
      : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl"
        data-testid="print-sample-dialog"
      >
        <DialogHeader>
          <DialogTitle>Archivos de impresión de prueba</DialogTitle>
          <DialogDescription>
            Solo personal. Se generan con los valores del formulario y los
            ajustes actuales; no se guardan ni crean un pedido.
          </DialogDescription>
        </DialogHeader>

        {step.kind === "ready" ? (
          <div className="space-y-3">
            {pdf ? (
              <iframe
                src={pdf.url}
                title={pdf.file.fileName}
                className="h-[60svh] w-full rounded-lg border"
              />
            ) : null}
            <ul className="divide-y rounded-lg border">
              {step.files.map(({ file, url }) => (
                <li
                  key={file.fileName}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{file.label}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {file.fileName}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {file.type === "application/pdf" ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonVariants({
                          variant: "ghost",
                          size: "sm",
                        })}
                      >
                        <ExternalLinkIcon data-icon="inline-start" />
                        Abrir
                      </a>
                    ) : null}
                    <a
                      href={url}
                      download={file.fileName}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <DownloadIcon data-icon="inline-start" />
                      Descargar
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
            <div className="space-y-1.5">
              <div className="bg-muted/40 flex aspect-square items-center justify-center overflow-hidden rounded-lg border bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] [background-size:16px_16px] p-2">
                {designSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local object URL
                  <img
                    src={designSrc}
                    alt="Diseño"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-muted-foreground text-xs">
                    Sin vista previa
                  </span>
                )}
              </div>
              <p className="text-muted-foreground truncate text-xs">
                {fileName}
              </p>
            </div>
            <div className="space-y-3">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                {rows.map((f) => (
                  <div key={f.label} className="contents">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="font-medium tabular-nums">{f.value}</dd>
                  </div>
                ))}
              </dl>
              {shown.map((n) => {
                const Icon = NOTICE_ICON[n.tone];
                return (
                  <p
                    key={n.text}
                    className={cn(
                      "flex gap-2 text-xs",
                      n.tone === "info" && "text-muted-foreground",
                      n.tone === "warn" && "text-amber-700 dark:text-amber-400",
                      n.tone === "error" && "text-destructive",
                    )}
                  >
                    <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
                    {n.text}
                  </p>
                );
              })}
              {step.kind === "error" ? (
                <p className="text-destructive text-xs" role="alert">
                  {step.message}
                </p>
              ) : null}
            </div>
            {planillaAdjustable && planilla && planillaOriginal ? (
              <section
                className="space-y-3 border-t pt-4 sm:col-span-2"
                aria-label="Ajustar planilla"
                data-testid="print-sample-planilla"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-medium">Ajustar planilla</h3>
                  <p className="text-muted-foreground text-xs">
                    {samePlanilla(planilla, planillaOriginal) ? (
                      "Sin cambios: la planilla tal cual."
                    ) : (
                      <>
                        <span data-testid="planilla-summary">
                          {planillaAdjustText(planilla)}
                        </span>{" "}
                        ·{" "}
                        <button
                          type="button"
                          className="text-brand-ink font-medium hover:underline"
                          onClick={() => setPlanillaChange(null)}
                        >
                          Como el original
                        </button>
                      </>
                    )}
                  </p>
                </div>
                <PlanillaAdjustPanel
                  src={designSrc}
                  config={planillaAdjustable.config}
                  digital={planillaAdjustable.digital}
                  adjust={planilla}
                  onChange={setPlanillaChange}
                />
              </section>
            ) : null}
            {adjustable ? (
              <section
                className="space-y-3 border-t pt-4 sm:col-span-2"
                aria-label="Ajustar impresión"
                data-testid="print-sample-adjust"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-medium">Ajustar impresión</h3>
                  <p className="text-muted-foreground text-xs">
                    {isNoAdjust(adjust) ? (
                      "Sin cambios: la hoja tal cual."
                    ) : (
                      <>
                        <span data-testid="adjust-summary">
                          {adjustText(adjust)}
                        </span>{" "}
                        ·{" "}
                        <button
                          type="button"
                          className="text-brand-ink font-medium hover:underline"
                          onClick={() => setAdjust(NO_ADJUST)}
                        >
                          Como el original
                        </button>
                      </>
                    )}
                  </p>
                </div>
                <SheetAdjustPanel
                  src={designSrc}
                  format={adjustable.format}
                  fit={adjustable.fit}
                  adjust={adjust}
                  onChange={setAdjust}
                />
              </section>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {step.kind === "ready" ? (
            <Button
              variant="outline"
              onClick={() => setStep({ kind: "confirm" })}
            >
              Volver a los datos
            </Button>
          ) : (
            <Button
              onClick={() => void run()}
              disabled={blocked || step.kind === "working"}
            >
              {step.kind === "working" ? (
                <Loader2Icon
                  aria-hidden
                  className="motion-safe:animate-spin"
                  data-icon="inline-start"
                />
              ) : (
                <PrinterIcon data-icon="inline-start" />
              )}
              {step.kind === "working" ? "Generando…" : "Generar archivos"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
