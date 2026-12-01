// src/components/site/hero-art.tsx
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** A stack of three labels that settles into place. */
export function HeroArt({
  className,
  gradientId = "hero-label",
}: {
  className?: string;
  /** Unique per instance on a page, so gradient ids never collide. */
  gradientId?: string;
}) {
  const cards = [
    { x: 40, y: 70, r: -9, from: "-18deg", fill: "fill-brand-2/40" },
    { x: 70, y: 46, r: 5, from: "14deg", fill: "fill-brand/25" },
  ];
  return (
    <svg
      viewBox="0 0 360 300"
      aria-hidden
      className={cn("h-auto w-full max-w-md", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      {cards.map((c, i) => (
        <g
          key={i}
          className="settle"
          style={{ "--i": i, "--r-from": c.from } as CSSProperties}
        >
          <rect
            x={c.x}
            y={c.y}
            width={240}
            height={160}
            rx={22}
            transform={`rotate(${c.r} ${c.x + 120} ${c.y + 80})`}
            className={cn(c.fill, "stroke-border")}
            strokeWidth={1.5}
          />
        </g>
      ))}
      <g
        className="settle"
        style={{ "--i": 2, "--r-from": "-6deg" } as CSSProperties}
      >
        <rect
          x={60}
          y={80}
          width={240}
          height={160}
          rx={22}
          fill={`url(#${gradientId})`}
        />
        <text
          x={180}
          y={160}
          textAnchor="middle"
          className="fill-white text-[34px] font-bold tracking-tight"
        >
          TU MARCA
        </text>
        <text
          x={180}
          y={192}
          textAnchor="middle"
          className="fill-white/90 text-[15px]"
        >
          Etiqueta personalizada
        </text>
      </g>
    </svg>
  );
}
