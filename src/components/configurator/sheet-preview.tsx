"use client";

import { useId } from "react";
import { shapePath } from "@/lib/configurator/shape-path";
import { SHEET_IN, type SheetLayout } from "@/lib/configurator/sheet-layout";
import type { LabelConfig } from "@/lib/configurator/types";
import {
  neededImagePx,
  useDevicePixelRatio,
  useSharpSrc,
  useSize,
} from "@/lib/design-file/sharp-src";
import type { DesignAsset } from "@/lib/design-file/types";
import { BASE_FILLS, MATERIAL_LOOKS } from "./material-looks";
import { DesignLayer } from "./preview-stage";

interface SheetPreviewProps {
  config: LabelConfig;
  asset: DesignAsset | null;
  layout: SheetLayout;
  showGuides: boolean;
  /** The Zoomable's zoom: the design copy is drawn this much larger. */
  zoom?: number;
}

const MARGIN_IN = 0.8;
const STROKE_IN = 0.02;

export function SheetPreview({
  config,
  asset,
  layout,
  showGuides,
  zoom = 1,
}: SheetPreviewProps) {
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, "");
  const id = (name: string) => `${uid}-${name}`;
  const landscape = layout.orientation === "landscape";
  const sheetW = landscape ? SHEET_IN.height : SHEET_IN.width;
  const sheetH = landscape ? SHEET_IN.width : SHEET_IN.height;
  // The printable area is centered on the sheet.
  const ox = MARGIN_IN + (sheetW - layout.area.width) / 2;
  const oy = MARGIN_IN + (sheetH - layout.area.height) / 2;
  const { widthIn: w, heightIn: h } = config;
  const look = MATERIAL_LOOKS[config.material];
  const labelPath = shapePath(config.shape, w, h);
  // Many small labels: draw a copy of the design shrunk to one label's size
  // on screen, so fine text stays legible (the browser's own shrink skips
  // pixels). The design covers the label, like the label view.
  const viewW = sheetW + MARGIN_IN * 2;
  const viewH = sheetH + MARGIN_IN * 2;
  // The SVG fills its panel and letterboxes the sheet: the drawn scale is
  // the tighter of the two sides, not the element's width.
  const [ref, svgSize] = useSize<SVGSVGElement>();
  const pxPerIn =
    Math.min(svgSize.width / viewW, svgSize.height / viewH) *
    useDevicePixelRatio() *
    zoom;
  const image = asset?.kind === "image" ? asset : null;
  const sharpSrc = useSharpSrc(
    image?.src ?? null,
    neededImagePx(image, w, h, pxPerIn, "cover"),
  );

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${viewW} ${viewH}`}
      className="h-full w-full select-none"
      role="img"
      aria-label={`Planilla tabloide de 11 × 17 in con ${layout.perSheet} etiquetas`}
      data-testid="sheet-preview"
    >
      <defs>
        <clipPath id={id("clip")}>
          <path d={labelPath} />
        </clipPath>
        <linearGradient id={id("sample")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--brand)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-2)" }} />
        </linearGradient>
        <filter id={id("material")}>
          <feColorMatrix type="saturate" values={String(look.saturation)} />
        </filter>
        {/* One label in its own w × h space; every placement <use>s it. */}
        <g id={id("label")}>
          <g clipPath={`url(#${id("clip")})`}>
            <rect width={w} height={h} fill={BASE_FILLS[look.base]} />
            <g filter={`url(#${id("material")})`}>
              <DesignLayer
                shape={config.shape}
                asset={asset}
                x={0}
                y={0}
                w={w}
                h={h}
                sampleFill={`url(#${id("sample")})`}
                imageSrc={sharpSrc}
              />
            </g>
          </g>
          {showGuides ? (
            <path
              d={labelPath}
              fill="none"
              stroke="#e0245e"
              strokeWidth={STROKE_IN}
            />
          ) : null}
        </g>
      </defs>

      <rect
        x={MARGIN_IN}
        y={MARGIN_IN}
        width={sheetW}
        height={sheetH}
        fill="#fff"
        stroke="#d4d4d0"
        strokeWidth={STROKE_IN}
      />
      <rect
        x={ox}
        y={oy}
        width={layout.area.width}
        height={layout.area.height}
        fill="none"
        stroke="#9ca3af"
        strokeWidth={STROKE_IN}
        strokeDasharray="0.15 0.1"
      />
      {layout.placements.map((p, i) => (
        <use
          key={i}
          href={`#${id("label")}`}
          data-testid="sheet-label"
          transform={
            p.rotated
              ? `translate(${ox + p.x + p.w} ${oy + p.y}) rotate(90)`
              : `translate(${ox + p.x} ${oy + p.y})`
          }
        />
      ))}
      {layout.perSheet === 0 ? (
        <text
          x={MARGIN_IN + sheetW / 2}
          y={MARGIN_IN + sheetH / 2}
          fontSize={0.45}
          textAnchor="middle"
          fill="#6b7280"
        >
          Tu etiqueta no cabe en la planilla.
        </text>
      ) : null}
    </svg>
  );
}
