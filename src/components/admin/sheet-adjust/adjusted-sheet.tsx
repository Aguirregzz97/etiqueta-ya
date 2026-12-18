"use client";

import { useEffect, useId, useState } from "react";
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";
import type { FitMode } from "@/lib/laser/fit";
import { reachOutline } from "@/lib/print/outline";
import {
  adjustedLabels,
  bleedPieces,
  fitRect,
  type Rect,
  type SheetAdjust,
} from "@/lib/print/sheet-adjust";

/** The image's width ÷ height once it loads (null before). */
function useImageRatio(src: string | null): number | null {
  const [ratio, setRatio] = useState<{ src: string; value: number } | null>(
    null,
  );
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight)
        setRatio({ src, value: img.naturalWidth / img.naturalHeight });
    };
    img.src = src;
    return () => {
      img.onload = null;
    };
  }, [src]);
  return ratio && ratio.src === src ? ratio.value : null;
}

/** A closed outline (label inches, y down) as SVG path data. */
function pathOf(points: [number, number][]): string {
  return (
    points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + " Z"
  );
}

/** The design stretched to fill a rectangle exactly. */
function Art({ src, at }: { src: string; at: Rect }) {
  return (
    <image
      href={src}
      x={at.x}
      y={at.y}
      width={at.w}
      height={at.h}
      preserveAspectRatio="none"
    />
  );
}

/**
 * The sheet as the adjusted PDF prints it: the design moved and bled (same
 * geometry as the file, `adjustedLabels`), clipped by the paper, with the
 * sheet's die cuts on top as dashed lines so staff see where it lands.
 * "label" zooms on the first label (where a fraction of a millimeter shows).
 */
export function AdjustedSheet({
  src,
  format,
  fit,
  adjust,
  view,
}: {
  /** The design as an image; null draws placeholders. */
  src: string | null;
  format: LaserFormat;
  fit: FitMode;
  adjust: SheetAdjust;
  view: "sheet" | "label";
}) {
  const id = `adj${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const w = format.labelWidthIn;
  const h = format.labelHeightIn;
  const r = format.cornerRadiusIn;
  const ratio = useImageRatio(src);
  // Where the design sits in a label (the bleed never moves or grows it).
  const placed =
    src && ratio
      ? fitRect({ w: ratio, h: 1 }, { x: 0, y: 0, w, h }, fit)
      : null;
  const dies = labelRects(format);
  const labels = adjustedLabels(format, adjust);
  const first = dies[0];
  const pad = Math.max(0.12, Math.min(w, h) * 0.25);
  const box =
    view === "sheet"
      ? { x: 0, y: 0, w: LETTER_IN.width, h: LETTER_IN.height }
      : {
          x: first.x - pad,
          y: first.y - pad,
          w: w + 2 * pad,
          h: h + 2 * pad,
        };
  // Lines stay about as thin on screen in both views.
  const line = (view === "sheet" ? LETTER_IN.width : box.w) / 400;
  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      className="bg-muted/60 mx-auto block max-h-[55vh] w-full rounded-lg"
      style={{ aspectRatio: `${box.w} / ${box.h}` }}
      data-testid="adjusted-sheet"
      data-view={view}
      aria-label="Vista previa de la hoja ajustada"
      role="img"
    >
      <defs>
        <clipPath id={`${id}-paper`}>
          <rect width={LETTER_IN.width} height={LETTER_IN.height} />
        </clipPath>
        {labels.map((l, i) => (
          // The same grown outline as the PDF: each rounded corner follows
          // its two sides' reach.
          <clipPath key={i} id={`${id}-c${i}`}>
            <path d={pathOf(reachOutline(w, h, l.reach, r))} />
          </clipPath>
        ))}
      </defs>
      <rect
        width={LETTER_IN.width}
        height={LETTER_IN.height}
        className="fill-paper"
      />
      <g clipPath={`url(#${id}-paper)`}>
        {labels.map((l, i) => (
          <g key={i} transform={`translate(${l.x} ${l.y})`}>
            <g clipPath={`url(#${id}-c${i})`}>
              {src && placed ? (
                <>
                  <Art src={src} at={placed} />
                  {bleedPieces(placed, w, h, {
                    lowX: l.reach.left,
                    highX: l.reach.right,
                    lowY: l.reach.top,
                    highY: l.reach.bottom,
                  }).map((p, j) => (
                    // A nested viewport clips to the bleed strip.
                    <svg
                      key={j}
                      x={p.clip.x}
                      y={p.clip.y}
                      width={p.clip.w}
                      height={p.clip.h}
                      viewBox={`${p.clip.x} ${p.clip.y} ${p.clip.w} ${p.clip.h}`}
                      preserveAspectRatio="none"
                    >
                      <Art src={src} at={p.target} />
                    </svg>
                  ))}
                </>
              ) : (
                <rect width={w} height={h} className="fill-brand/15" />
              )}
            </g>
          </g>
        ))}
      </g>
      {/* The sheet's die cuts: they don't move. */}
      <g
        fill="none"
        className="stroke-cut"
        strokeWidth={line}
        strokeDasharray={`${line * 4} ${line * 3}`}
      >
        {dies.map((d, i) => (
          <rect key={i} x={d.x} y={d.y} width={w} height={h} rx={r} />
        ))}
      </g>
      <rect
        width={LETTER_IN.width}
        height={LETTER_IN.height}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.25}
        strokeWidth={line}
      />
    </svg>
  );
}
