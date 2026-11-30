"use client";

import { useId, useState } from "react";
import type { LabelConfig } from "@/lib/configurator/types";
import { shapePath } from "@/lib/configurator/shape-path";
import { formatLength } from "@/lib/configurator/units";
import type { DesignAsset } from "@/lib/design-file/types";
import { BASE_FILLS, MATERIAL_LOOKS } from "./material-looks";
import { PLACEHOLDER_SHORT } from "./messages";
import { useAnimatedNumber } from "./use-animated-number";

const BACKDROP_GRADIENTS = {
  glass: ["#dfe9ec", "#f7fbfc"],
  amber: ["#6b3e1f", "#a8683a"],
  dark: ["#1f2326", "#3a4046"],
} as const;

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
  const fontSize = margin * 0.28;
  const viewW = w + margin * 2;
  const viewH = h + margin * 2;
  const x = margin;
  const y = margin;

  const look = MATERIAL_LOOKS[config.material];
  const laminated = config.finish === "laminated";
  const hasShine = laminated || look.shine;
  const isClear = config.material === "bopp-clear";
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
  const [backdropFrom, backdropTo] = BACKDROP_GRADIENTS[config.backdrop];

  return (
    <svg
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
        <pattern
          id={id("checker")}
          width="0.4"
          height="0.4"
          patternUnits="userSpaceOnUse"
        >
          <rect width="0.4" height="0.4" fill="#f4f3ef" />
          <rect width="0.2" height="0.2" fill="#e9e7e1" />
          <rect x="0.2" y="0.2" width="0.2" height="0.2" fill="#e9e7e1" />
        </pattern>
        <linearGradient id={id("backdrop")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={backdropFrom} />
          <stop offset="0.5" stopColor={backdropTo} />
          <stop offset="1" stopColor={backdropFrom} />
        </linearGradient>
        <linearGradient id={id("metal")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8d939a" />
          <stop offset="0.3" stopColor="#e6e9ec" />
          <stop offset="0.55" stopColor="#9aa0a6" />
          <stop offset="0.8" stopColor="#f3f4f5" />
          <stop offset="1" stopColor="#8a9096" />
        </linearGradient>
        <linearGradient id={id("shine")} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.58" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("sample")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7a45" />
          <stop offset="1" stopColor="#ffc24b" />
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

      <rect
        width={viewW}
        height={viewH}
        fill={isClear ? `url(#${id("backdrop")})` : `url(#${id("checker")})`}
      />

      {isClear ? null : (
        <path
          d={labelPath}
          fill="#000"
          opacity={0.18}
          transform={`translate(${w * 0.01} ${h * 0.02})`}
          filter={`url(#${id("shadow")})`}
        />
      )}

      <g clipPath={`url(#${id("clip")})`}>
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={
            look.base === "metal"
              ? `url(#${id("metal")})`
              : BASE_FILLS[look.base]
          }
        />
        <g
          filter={`url(#${id("material")})`}
          opacity={look.artOpacity}
          style={{ mixBlendMode: look.blend }}
        >
          <DesignLayer
            shape={config.shape}
            asset={asset}
            x={x}
            y={y}
            w={w}
            h={h}
            sampleFill={`url(#${id("sample")})`}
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
          <rect x={x} y={y} width={w} height={h} fill="#fff" opacity={0.06} />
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

      {showGuides && config.shape !== "file-contour" ? (
        <path
          d={cutPath}
          fill="none"
          stroke="#e0245e"
          strokeWidth={Math.max(w, h) * 0.003}
          strokeDasharray={`${Math.max(w, h) * 0.02} ${Math.max(w, h) * 0.012}`}
          data-testid="cut-line"
        />
      ) : null}

      {showGuides && config.shape === "file-contour" ? (
        <text
          x={x + w / 2}
          y={y - fontSize * 0.6}
          fontSize={fontSize}
          textAnchor="middle"
          fill="#e0245e"
        >
          Corte según tu archivo
        </text>
      ) : null}

      {showGuides ? (
        <g
          fill="currentColor"
          stroke="currentColor"
          className="text-muted-foreground"
          fontSize={fontSize}
        >
          <line
            x1={x}
            x2={x + w}
            y1={y + h + margin * 0.45}
            y2={y + h + margin * 0.45}
            strokeWidth={fontSize * 0.06}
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
            strokeWidth={fontSize * 0.06}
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
}

// Shrinks a font so the text (approx. 0.6em per character) fits maxWidth.
function fitFont(text: string, preferred: number, maxWidth: number): number {
  return Math.min(preferred, maxWidth / (Math.max(1, text.length) * 0.6));
}

function DesignLayer({
  shape,
  asset,
  x,
  y,
  w,
  h,
  sampleFill,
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
      href={asset.src}
      x={x}
      y={y}
      width={w}
      height={h}
      preserveAspectRatio="xMidYMid slice"
    />
  );
}
