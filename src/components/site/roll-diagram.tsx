import type { CSSProperties } from "react";
import { formatInches } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

/** A thermal roll with its label strip unrolled to the right. */
export function RollDiagram({
  widthIn,
  heightIn,
  className,
}: {
  widthIn: number;
  heightIn: number;
  className?: string;
}) {
  // The strip is 64 units tall and represents the label width (4 in).
  const unit = 64 / widthIn;
  const labelLen = heightIn * unit;
  const gap = 4;
  const startX = 92;
  const labels: number[] = [];
  for (let x = startX + 6; x + labelLen <= 312; x += labelLen + gap) {
    labels.push(x);
  }
  return (
    <svg
      viewBox="0 0 320 180"
      role="img"
      aria-label={`Rollo de etiquetas de ${formatInches(widthIn)} × ${formatInches(heightIn)} in`}
      data-testid="roll-diagram"
      className={cn("h-auto w-full max-w-md", className)}
    >
      <rect
        x={startX}
        y={58}
        width={226}
        height={64}
        rx={3}
        className="fill-paper stroke-paper-foreground/15"
        strokeWidth={1.5}
      />
      {labels.map((x, i) => (
        <rect
          key={`${heightIn}-${i}`}
          x={x}
          y={62}
          width={labelLen}
          height={56}
          rx={4}
          className="label-pop fill-brand/10 stroke-brand"
          strokeWidth={1.5}
          style={{ "--delay": `${i * 60}ms` } as CSSProperties}
        />
      ))}
      <circle
        cx={64}
        cy={90}
        r={56}
        className="fill-paper stroke-paper-foreground/15"
        strokeWidth={1.5}
      />
      <circle
        cx={64}
        cy={90}
        r={46}
        className="stroke-paper-foreground/15 fill-none"
        strokeWidth={1}
      />
      <circle
        cx={64}
        cy={90}
        r={18}
        className="fill-paper-foreground/10 stroke-paper-foreground/15"
        strokeWidth={1.5}
      />
      <text
        x={startX + 6 + Math.min(labelLen, 220) / 2}
        y={150}
        textAnchor="middle"
        className="fill-muted-foreground text-[13px]"
      >
        {formatInches(widthIn)} × {formatInches(heightIn)} in
      </text>
    </svg>
  );
}
