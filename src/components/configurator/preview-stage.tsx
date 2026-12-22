"use client";

import { useId, useState } from "react";
import type { LabelConfig } from "@/lib/configurator/types";
import { shapePath } from "@/lib/configurator/shape-path";
import { formatLength } from "@/lib/configurator/units";
import {
  neededImagePx,
  useDevicePixelRatio,
  useSharpSrc,
  useSize,
} from "@/lib/design-file/sharp-src";
import type { DesignAsset } from "@/lib/design-file/types";
import { BASE_FILLS, MATERIAL_LOOKS } from "./material-looks";
import { PLACEHOLDER_SHORT } from "./messages";
import { useAnimatedNumber } from "./use-animated-number";

interface PreviewStageProps {
  config: LabelConfig;
  asset: DesignAsset | null;
  showGuides: boolean;
}

export function PreviewStage({ config, asset, showGuides }: PreviewStageProps) {
  const w = useAnimatedNumber(config.widthIn);
  const h = useAnimatedNumber(config.heightIn);
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, "");
  const [pointerX, setPointerX] = useState<number | null>(null);

  const margin = Math.max(0.6, Math.max(w, h) * 0.12);
  const fontSize = margin * 0.2;
  const viewW = w + margin * 2;
  const viewH = h + margin * 2;
  const x = margin;
  const y = margin;

  const look = MATERIAL_LOOKS[config.material];
  const laminated = config.laminate !== "none";
  const hasShine =
    config.laminate === "gloss" || (config.laminate === "none" && look.shine);
  const labelPath = shapePath(config.shape, w, h, x, y);
  const cut = 0.04;
  const cutPath = shapePath(
    config.shape,
    w + cut * 2,
    h + cut * 2,
    x - cut,
    y - cut,
  );
  const id = (name: string) => `${uid}-${name}`;
  // A copy of the design shrunk to the size it's drawn at: the browser's
  // own shrink of a big image skips pixels, so fine text turns jagged.
  // Sized for where the animation ends (the size picked), not each frame:
  // otherwise one resize would make a copy at every level it passes.
  const [ref, svgSize] = useSize<SVGSVGElement>();
  const endMargin = Math.max(
    0.6,
    Math.max(config.widthIn, config.heightIn) * 0.12,
  );
  const pxPerIn =
    Math.min(
      svgSize.width / (config.widthIn + endMargin * 2),
      svgSize.height / (config.heightIn + endMargin * 2),
    ) * useDevicePixelRatio();
  const image = asset?.kind === "image" ? asset : null;
  const sharpSrc = useSharpSrc(
    image?.src ?? null,
    neededImagePx(image, config.widthIn, config.heightIn, pxPerIn, "cover"),
  );

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${viewW} ${viewH}`}
      className="h-full w-full touch-pan-y select-none"
      role="img"
      aria-label={`Vista previa de tu etiqueta de ${formatLength(config.widthIn, config.unit)} por ${formatLength(config.heightIn, config.unit)}`}
      data-testid="preview-stage"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPointerX((e.clientX - rect.left) / rect.width);
      }}
      onPointerLeave={() => setPointerX(null)}
    >
      <defs>
        <clipPath id={id("clip")}>
          <path d={labelPath} />
        </clipPath>
        <linearGradient id={id("shine")} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.58" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("sample")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--brand)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-2)" }} />
        </linearGradient>
        <filter id={id("material")}>
          <feColorMatrix type="saturate" values={String(look.saturation)} />
        </filter>
        <filter id={id("grain")} x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="40"
            numOctaves="2"
            seed="3"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <filter id={id("shadow")} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={Math.max(w, h) * 0.015} />
        </filter>
      </defs>

      <path
        d={labelPath}
        fill="#000"
        opacity={0.18}
        transform={`translate(${w * 0.01} ${h * 0.02})`}
        filter={`url(#${id("shadow")})`}
      />

      <g clipPath={`url(#${id("clip")})`}>
        <rect x={x} y={y} width={w} height={h} fill={BASE_FILLS[look.base]} />
        <g filter={`url(#${id("material")})`}>
          <DesignLayer
            shape={config.shape}
            asset={asset}
            x={x}
            y={y}
            w={w}
            h={h}
            sampleFill={`url(#${id("sample")})`}
            imageSrc={sharpSrc}
          />
        </g>
        {look.grain ? (
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            filter={`url(#${id("grain")})`}
            opacity={0.08}
            style={{ mixBlendMode: "multiply" }}
          />
        ) : null}
        {laminated ? (
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill="#fff"
            opacity={config.laminate === "matte" ? 0.12 : 0.06}
          />
        ) : null}
        {hasShine ? (
          <rect
            x={x - w}
            y={y}
            width={w * 3}
            height={h}
            fill={`url(#${id("shine")})`}
            className={pointerX === null ? "shine-auto" : undefined}
            style={
              pointerX === null
                ? undefined
                : { transform: `translateX(${(pointerX - 0.5) * w * 1.6}px)` }
            }
          />
        ) : null}
      </g>

      {laminated ? (
        <path
          d={labelPath}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.6}
          strokeWidth={Math.max(w, h) * 0.004}
        />
      ) : null}

      {showGuides ? (
        <path
          d={cutPath}
          fill="none"
          stroke="var(--brand)"
          strokeWidth={Math.max(w, h) * 0.004}
          strokeDasharray={`${Math.max(w, h) * 0.02} ${Math.max(w, h) * 0.012}`}
          data-testid="cut-line"
        />
      ) : null}

      {showGuides ? (
        <g
          fill="currentColor"
          stroke="currentColor"
          className="text-muted-foreground"
          fontSize={fontSize}
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          <line
            x1={x}
            x2={x + w}
            y1={y + h + margin * 0.45}
            y2={y + h + margin * 0.45}
            strokeWidth={fontSize * 0.05}
            strokeOpacity={0.6}
          />
          <text
            x={x + w / 2}
            y={y + h + margin * 0.45 + fontSize * 1.2}
            textAnchor="middle"
            stroke="none"
          >
            {formatLength(config.widthIn, config.unit)}
          </text>
          <line
            x1={x + w + margin * 0.45}
            x2={x + w + margin * 0.45}
            y1={y}
            y2={y + h}
            strokeWidth={fontSize * 0.05}
            strokeOpacity={0.6}
          />
          <text
            x={x + w + margin * 0.45 + fontSize * 1.2}
            y={y + h / 2}
            textAnchor="middle"
            stroke="none"
            transform={`rotate(90 ${x + w + margin * 0.45 + fontSize * 1.2} ${y + h / 2})`}
          >
            {formatLength(config.heightIn, config.unit)}
          </text>
        </g>
      ) : null}
    </svg>
  );
}

interface DesignLayerProps {
  shape: LabelConfig["shape"];
  asset: DesignAsset | null;
  x: number;
  y: number;
  w: number;
  h: number;
  sampleFill: string;
  /** A shrunk copy of the image for small drawings (the planilla). */
  imageSrc?: string | null;
}

// Shrinks a font so the text (approx. 0.6em per character) fits maxWidth.
function fitFont(text: string, preferred: number, maxWidth: number): number {
  return Math.min(preferred, maxWidth / (Math.max(1, text.length) * 0.6));
}

export function DesignLayer({
  shape,
  asset,
  x,
  y,
  w,
  h,
  sampleFill,
  imageSrc,
}: DesignLayerProps) {
  const s = Math.min(w, h);
  const round = shape === "circle" || shape === "oval";
  const maxWidth = w * (round ? 0.7 : 0.8);
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (!asset) {
    const title = "TU MARCA";
    const sub = "Etiqueta de ejemplo";
    const titleSize = fitFont(title, s * 0.2, maxWidth);
    const subSize = fitFont(sub, s * 0.08, maxWidth);
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill={sampleFill} />
        <text
          x={cx}
          y={cy}
          fontSize={titleSize}
          fontWeight={800}
          fill="#fff"
          textAnchor="middle"
        >
          {title}
        </text>
        <text
          x={cx}
          y={cy + titleSize * 0.8}
          fontSize={subSize}
          fill="#fff"
          textAnchor="middle"
        >
          {sub}
        </text>
      </g>
    );
  }
  if (asset.kind === "placeholder") {
    const name =
      asset.fileName.length > 28
        ? `${asset.fileName.slice(0, 25)}…`
        : asset.fileName;
    const tip = PLACEHOLDER_SHORT[asset.reason];
    const nameSize = fitFont(name, s * 0.09, maxWidth);
    const tipSize = fitFont(tip, s * 0.065, maxWidth);
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill="#e7e5e0" />
        <text
          x={cx}
          y={cy - nameSize * 0.4}
          fontSize={nameSize}
          fontWeight={600}
          fill="#444"
          textAnchor="middle"
        >
          {name}
        </text>
        <text
          x={cx}
          y={cy + tipSize * 1.4}
          fontSize={tipSize}
          fill="#666"
          textAnchor="middle"
        >
          {tip}
        </text>
      </g>
    );
  }
  return (
    <image
      href={imageSrc ?? asset.src}
      x={x}
      y={y}
      width={w}
      height={h}
      preserveAspectRatio="xMidYMid slice"
    />
  );
}
