"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fitDirection, matchesRatio } from "@/lib/laser/fit";
import type { LaserFormat } from "@/lib/laser/formats";
import {
  exactSizes,
  fixAdvice,
  ratioLabel,
  shapeSentence,
} from "@/lib/laser/size-guide";
import { cn } from "@/lib/utils";

/** A shape drawn at its proportion, fitted in a small square. */
function Shape({
  ratio,
  tone = "label",
  className,
}: {
  ratio: number;
  tone?: "label" | "design";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex size-14 shrink-0 items-center justify-center",
        className,
      )}
      aria-hidden
    >
      <div
        className={cn(
          "rounded-[3px] border-2",
          tone === "label"
            ? "border-brand bg-brand/10"
            : "border-amber-500 bg-amber-500/15",
        )}
        style={
          ratio >= 1
            ? { width: "100%", aspectRatio: String(ratio) }
            : { height: "100%", aspectRatio: String(ratio) }
        }
      />
    </div>
  );
}

const sectionTitle = "text-foreground text-sm font-semibold";

/**
 * "¿Cómo hago que mi diseño encaje?": what a label's shape means, how the
 * uploaded design compares, and the exact size for every format.
 */
export function SizeGuideDialog({
  open,
  onOpenChange,
  formats,
  format,
  ratio,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formats: readonly LaserFormat[];
  /** The selected format. */
  format: LaserFormat;
  /** The uploaded design's width ÷ height; null without a measurable one. */
  ratio: number | null;
}) {
  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  const sizes = exactSizes(w, h);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl"
        data-testid="size-guide"
      >
        <DialogHeader>
          <DialogTitle>¿Cómo hago que mi diseño encaje?</DialogTitle>
          <DialogDescription>
            Cada formato tiene una forma. Si tu diseño tiene la misma, llena la
            etiqueta sin recortes ni espacios en blanco.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <h3 className={sectionTitle}>La forma de tu etiqueta</h3>
          <div className="flex items-center gap-3">
            <Shape ratio={w / h} />
            <div className="space-y-0.5">
              <p className="text-pretty">{shapeSentence(w, h)}</p>
              <p className="text-muted-foreground text-xs">
                Proporción {ratioLabel(w, h)} (ancho : alto)
              </p>
            </div>
          </div>
        </section>

        {ratio !== null ? (
          <section className="space-y-2" data-testid="guide-your-design">
            <h3 className={sectionTitle}>Tu diseño</h3>
            <div className="flex items-center gap-3">
              <div className="flex shrink-0 items-center gap-1">
                <Shape ratio={ratio} tone="design" />
                <span className="text-muted-foreground text-xs">vs</span>
                <Shape ratio={w / h} />
              </div>
              <p className="text-pretty">
                {fixAdvice(fitDirection(ratio, format))}
              </p>
            </div>
          </section>
        ) : null}

        <p className="bg-muted/50 rounded-lg px-3 py-2">
          Medida exacta de esta etiqueta:{" "}
          <strong className="tabular-nums">{sizes.inches}</strong>
          <span className="text-muted-foreground tabular-nums">
            {" "}
            · {sizes.cm} · {sizes.px}
          </span>
        </p>

        <section className="space-y-2">
          <h3 className={sectionTitle}>Qué medida usar para cada formato</h3>
          <ul className="divide-y rounded-lg border">
            {formats.map((f) => {
              const s = exactSizes(f.labelWidthIn, f.labelHeightIn);
              const yours =
                ratio !== null &&
                matchesRatio(ratio, f.labelWidthIn / f.labelHeightIn);
              const template = `/api/laser/plantilla/${f.id}`;
              return (
                <li
                  key={f.id}
                  data-testid={`guide-row-${f.id}`}
                  className={cn(
                    "flex items-center gap-3 p-2.5",
                    f.id === format.id && "bg-brand/5",
                  )}
                >
                  <Shape
                    ratio={f.labelWidthIn / f.labelHeightIn}
                    className="size-10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {f.perSheet} por hoja · {f.name}
                      {yours ? (
                        <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          ✓ Tu diseño
                        </span>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {s.inches} · {s.cm} · {s.px}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2 text-xs">
                    <a
                      href={template}
                      download
                      className="text-brand-ink font-medium underline-offset-4 hover:underline"
                    >
                      PDF
                    </a>
                    <a
                      href={`${template}?tipo=png`}
                      download
                      className="text-brand-ink font-medium underline-offset-4 hover:underline"
                    >
                      PNG
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-muted-foreground text-xs text-pretty">
            En Canva: Crear un diseño → Tamaño personalizado → escribe la medida
            en pulgadas o px. Las plantillas traen el tamaño exacto.
          </p>
        </section>
      </DialogContent>
    </Dialog>
  );
}
