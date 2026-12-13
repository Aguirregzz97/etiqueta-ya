import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

// A tabloid planilla (11 × 17 in, drawn in inches) with labels of every
// shape nested on it, like the sheets we print. Each label's cut line traces
// itself once on load (.cut-line in globals.css), the way the laser cuts it.
// The artwork colours are customers' printed labels, so they stay the same
// in dark mode, like the white paper.

type Shape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; r: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number };

interface Label {
  shape: Shape;
  fill: string;
  ink: string;
  name: string;
  detail?: string;
  /** Font size of the name, in inches. */
  size: number;
}

const NAVY = "oklch(0.28 0.06 262)";
const CREAM = "oklch(0.97 0.02 85)";

const LABELS: Label[] = [
  {
    shape: { kind: "ellipse", cx: 2.25, cy: 6.95, rx: 1.45, ry: 1.45 },
    fill: "oklch(0.84 0.14 80)",
    ink: "oklch(0.32 0.07 60)",
    name: "Miel",
    detail: "de Galeana",
    size: 0.62,
  },
  {
    shape: { kind: "ellipse", cx: 5.5, cy: 6.95, rx: 1.45, ry: 1.45 },
    fill: NAVY,
    ink: CREAM,
    name: "Café",
    detail: "de olla",
    size: 0.62,
  },
  {
    shape: { kind: "ellipse", cx: 8.75, cy: 6.95, rx: 1.45, ry: 1.45 },
    fill: "oklch(0.93 0.04 240)",
    ink: "oklch(0.42 0.16 262)",
    name: "Velas",
    detail: "de soya",
    size: 0.56,
  },
  {
    shape: { kind: "ellipse", cx: 3.05, cy: 10.35, rx: 2.35, ry: 1.35 },
    fill: "oklch(0.48 0.16 28)",
    ink: CREAM,
    name: "Salsa macha",
    detail: "Picor medio",
    size: 0.5,
  },
  {
    shape: { kind: "ellipse", cx: 7.95, cy: 10.35, rx: 2.35, ry: 1.35 },
    fill: "oklch(0.9 0.05 150)",
    ink: "oklch(0.34 0.07 155)",
    name: "Jabón de avena",
    detail: "Hecho a mano",
    size: 0.44,
  },
  {
    shape: { kind: "rect", x: 0.7, y: 12.2, w: 4.65, h: 1.95, r: 0.14 },
    fill: "oklch(0.38 0.12 5)",
    ink: CREAM,
    name: "Agua de jamaica",
    size: 0.42,
  },
  {
    shape: { kind: "rect", x: 5.65, y: 12.2, w: 4.65, h: 1.95, r: 0.14 },
    fill: CREAM,
    ink: "oklch(0.4 0.08 55)",
    name: "Galletas de nuez",
    size: 0.42,
  },
  {
    shape: { kind: "rect", x: 0.7, y: 14.45, w: 4.65, h: 1.95, r: 0.6 },
    fill: "oklch(0.88 0.06 225)",
    ink: NAVY,
    name: "Crema natural",
    size: 0.42,
  },
  {
    shape: { kind: "rect", x: 5.65, y: 14.45, w: 4.65, h: 1.95, r: 0.6 },
    fill: "oklch(0.9 0.09 95)",
    ink: "oklch(0.36 0.07 70)",
    name: "Pan de elote",
    size: 0.42,
  },
];

const BRAND: Shape = { kind: "rect", x: 0.7, y: 0.7, w: 9.6, h: 4.4, r: 0.5 };

function ShapeEl({
  shape,
  ...props
}: { shape: Shape } & React.SVGProps<SVGRectElement & SVGEllipseElement>) {
  return shape.kind === "rect" ? (
    <rect
      x={shape.x}
      y={shape.y}
      width={shape.w}
      height={shape.h}
      rx={shape.r}
      {...props}
    />
  ) : (
    <ellipse
      cx={shape.cx}
      cy={shape.cy}
      rx={shape.rx}
      ry={shape.ry}
      {...props}
    />
  );
}

function center(shape: Shape): { x: number; y: number } {
  return shape.kind === "rect"
    ? { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 }
    : { x: shape.cx, y: shape.cy };
}

/** The cut line: drawn over the artwork, traced in order on load. */
function Cut({ shape, i }: { shape: Shape; i: number }) {
  return (
    <ShapeEl
      shape={shape}
      pathLength={1}
      fill="none"
      className="cut-line"
      style={{ "--i": i } as CSSProperties}
    />
  );
}

function Text({
  x,
  y,
  size,
  fill,
  weight = 700,
  stretch = "112.5%",
  children,
}: {
  x: number;
  y: number;
  size: number;
  fill: string;
  weight?: number;
  stretch?: string;
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={weight}
      fill={fill}
      textAnchor="middle"
      dominantBaseline="central"
      style={{ fontStretch: stretch }}
    >
      {children}
    </text>
  );
}

// Print-and-cut registration marks: the cutter finds the sheet by them.
const MARKS = [
  [0.2, 0.2],
  [10.55, 0.2],
  [0.2, 16.55],
  [10.55, 16.55],
] as const;

export function CutSheet({ className }: { className?: string }) {
  const brand = center(BRAND);
  return (
    <svg
      viewBox="0 0 11 17"
      role="img"
      aria-label="Una planilla con etiquetas de varias formas, cada una con su línea de corte"
      className={cn("cut-sheet h-auto w-full", className)}
    >
      <rect width={11} height={17} rx={0.08} className="fill-paper" />
      {MARKS.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={0.25}
          height={0.25}
          className="fill-paper-foreground"
        />
      ))}

      <ShapeEl shape={BRAND} fill="oklch(0.41 0.11 262)" />
      <Text
        x={brand.x}
        y={brand.y - 0.35}
        size={1.3}
        fill="white"
        weight={800}
        stretch="125%"
      >
        Tu marca
      </Text>
      <Text
        x={brand.x}
        y={brand.y + 0.85}
        size={0.4}
        fill="white"
        weight={500}
        stretch="100%"
      >
        Etiqueta personalizada
      </Text>

      {LABELS.map((label) => {
        const c = center(label.shape);
        return (
          <g key={label.name}>
            <ShapeEl shape={label.shape} fill={label.fill} />
            <Text
              x={c.x}
              y={label.detail ? c.y - label.size * 0.35 : c.y}
              size={label.size}
              fill={label.ink}
            >
              {label.name}
            </Text>
            {label.detail ? (
              <Text
                x={c.x}
                y={c.y + label.size * 0.6}
                size={label.size * 0.48}
                fill={label.ink}
                weight={500}
                stretch="100%"
              >
                {label.detail}
              </Text>
            ) : null}
          </g>
        );
      })}

      <Cut shape={BRAND} i={0} />
      {LABELS.map((label, i) => (
        <Cut key={label.name} shape={label.shape} i={i + 1} />
      ))}
    </svg>
  );
}
