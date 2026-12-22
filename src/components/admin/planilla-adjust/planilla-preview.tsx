"use client";

import { useEffect, useId, useState } from "react";
import type { LabelConfig } from "@/lib/configurator/types";
import { MARK, markCentersIn } from "@/lib/print/frame";
import type { PrintLayout } from "@/lib/print/line-layout";
import { labelOutline, type Point } from "@/lib/print/outline";
import {
  bleedPieces,
  curvedCut,
  fitRect,
  RING_UNDERLAP_IN,
  radialBleedBands,
  type Rect,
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

const pathOf = (pts: Point[]) =>
  `M${pts.map(([x, y]) => `${x} ${y}`).join("L")}Z`;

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
 * The planilla as its PDF prints it: every label at the corrected layout,
 * the design cover-fitted with its edges stretched over the bleed (circles
 * and ovals: their curved edge pushed out; same geometry as the file), the cut lines dashed on top and the cutter's
 * registration marks. "label" zooms on the first label and its neighbors.
 */
export function PlanillaPreview({
  src,
  config,
  layout,
  bleedIn,
  keepOutIn = 0,
  view,
}: {
  /** The design as an image; null draws placeholders. */
  src: string | null;
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">;
  layout: PrintLayout;
  bleedIn: number;
  /** Radius around each mark's center no cut may enter (0 = none drawn). */
  keepOutIn?: number;
  view: "sheet" | "label";
}) {
  const id = `pla${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { shape, widthIn: w, heightIn: h } = config;
  const ratio = useImageRatio(src);
  const placed =
    src && ratio
      ? fitRect({ w: ratio, h: 1 }, { x: 0, y: 0, w, h }, "cover")
      : null;
  const curved = curvedCut(shape);
  // Circles and ovals: the ring past the cut in bands, outermost first,
  // each from just inside the cut to its edge (stacked, as the PDF); other
  // shapes stretch the box's edges.
  const bands =
    placed && curved ? radialBleedBands(placed, w, h, bleedIn).reverse() : [];
  const under = pathOf(labelOutline(shape, w, h, -RING_UNDERLAP_IN));
  const pieces =
    placed && !curved
      ? bleedPieces(placed, w, h, {
          lowX: bleedIn,
          highX: bleedIn,
          lowY: bleedIn,
          highY: bleedIn,
        })
      : [];
  const clip = pathOf(labelOutline(shape, w, h, bleedIn));
  const cut = pathOf(labelOutline(shape, w, h));
  const { ox, oy } = layout.origin;
  const first = layout.placements[0];
  const pad = Math.max(0.2, Math.min(first.w, first.h) * 0.6);
  const page = layout.page;
  const box =
    view === "sheet"
      ? { x: 0, y: 0, w: page.width, h: page.height }
      : {
          x: ox + first.x - pad,
          y: oy + first.y - pad,
          w: first.w + 2 * pad,
          h: first.h + 2 * pad,
        };
  // Lines stay about as thin on screen in both views.
  const line = box.w / 400;
  const markR = MARK.diameterMm / 2 / 25.4;
  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      className="bg-muted/60 mx-auto block max-h-[55vh] w-full rounded-lg"
      style={{ aspectRatio: `${box.w} / ${box.h}` }}
      data-testid="planilla-preview"
      data-view={view}
      aria-label="Vista previa de la planilla ajustada"
      role="img"
    >
      <defs>
        {/* In each label's own space (the label at 0,0, y down). */}
        <clipPath id={`${id}-clip`}>
          <path d={clip} />
        </clipPath>
        <clipPath id={`${id}-cut`}>
          <path d={cut} />
        </clipPath>
        {bands.map((band, i) => (
          <clipPath key={i} id={`${id}-band${i}`}>
            <path
              clipRule="evenodd"
              d={`${pathOf(labelOutline(shape, w, h, band.outer))}${under}`}
            />
          </clipPath>
        ))}
      </defs>
      <rect width={page.width} height={page.height} className="fill-paper" />
      {layout.placements.map((p, i) => (
        <g
          key={i}
          transform={
            p.rotated
              ? `translate(${ox + p.x + p.w} ${oy + p.y}) rotate(90)`
              : `translate(${ox + p.x} ${oy + p.y})`
          }
        >
          {curved && src && placed ? (
            <>
              {bands.map((band, j) => (
                <g key={j} clipPath={`url(#${id}-band${j})`}>
                  <Art src={src} at={band.target} />
                </g>
              ))}
              <g clipPath={`url(#${id}-cut)`}>
                <Art src={src} at={placed} />
              </g>
            </>
          ) : (
            <g clipPath={`url(#${id}-clip)`}>
              {src && placed ? (
                <>
                  <Art src={src} at={placed} />
                  {pieces.map((piece, j) => (
                    // A nested viewport clips to the bleed strip.
                    <svg
                      key={j}
                      x={piece.clip.x}
                      y={piece.clip.y}
                      width={piece.clip.w}
                      height={piece.clip.h}
                      viewBox={`${piece.clip.x} ${piece.clip.y} ${piece.clip.w} ${piece.clip.h}`}
                      preserveAspectRatio="none"
                    >
                      <Art src={src} at={piece.target} />
                    </svg>
                  ))}
                </>
              ) : (
                <rect
                  x={-bleedIn}
                  y={-bleedIn}
                  width={w + 2 * bleedIn}
                  height={h + 2 * bleedIn}
                  className="fill-brand/15"
                />
              )}
            </g>
          )}
          <path
            d={cut}
            fill="none"
            className="stroke-cut"
            strokeWidth={line}
            strokeDasharray={`${line * 4} ${line * 3}`}
          />
        </g>
      ))}
      {keepOutIn > 0
        ? markCentersIn(layout.orientation).map(([x, y]) => (
            <circle
              key={`keep-${x}-${y}`}
              cx={x}
              cy={y}
              r={keepOutIn}
              className="fill-warning/15 stroke-warning"
              strokeWidth={line}
              strokeDasharray={`${line * 2} ${line * 2}`}
              data-testid="mark-keep-out"
            />
          ))
        : null}
      {markCentersIn(layout.orientation).map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={markR}
          className="fill-paper-foreground"
        />
      ))}
      <rect
        width={page.width}
        height={page.height}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.25}
        strokeWidth={line}
      />
    </svg>
  );
}
