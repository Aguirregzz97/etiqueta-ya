import type { CSSProperties } from "react";
import {
  LETTER_IN,
  formatInches,
  labelRects,
  type LaserFormat,
} from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

/** The whole sheet finishes popping in within ~400 ms (last delay + 260 ms pop). */
const MAX_STAGGER_MS = 140;

export function SheetDiagram({
  format,
  className,
}: {
  format: LaserFormat;
  className?: string;
}) {
  const rects = labelRects(format);
  const step = Math.min(40, MAX_STAGGER_MS / Math.max(1, rects.length - 1));
  return (
    <svg
      viewBox={`0 0 ${LETTER_IN.width} ${LETTER_IN.height}`}
      role="img"
      aria-label={`Hoja carta con ${format.perSheet} ${format.perSheet === 1 ? "etiqueta" : "etiquetas"} de ${formatInches(format.labelWidthIn)} × ${formatInches(format.labelHeightIn)} in`}
      data-testid="sheet-diagram"
      className={cn("h-auto w-full max-w-sm drop-shadow-sm", className)}
    >
      <rect
        width={LETTER_IN.width}
        height={LETTER_IN.height}
        className="fill-paper stroke-paper-foreground/15"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {/* Keyed by format so a change remounts and replays the animation. */}
      <g key={format.id}>
        {rects.map((r, i) => (
          <rect
            key={i}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            rx={format.cornerRadiusIn}
            className="label-pop fill-brand/10 stroke-brand"
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
            style={{ "--delay": `${Math.round(i * step)}ms` } as CSSProperties}
            data-testid="sheet-diagram-label"
          />
        ))}
      </g>
    </svg>
  );
}
