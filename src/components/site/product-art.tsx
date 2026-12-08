import { cn } from "@/lib/utils";

/** Line-art placeholders until real product photos exist. */
export function ProductArt({
  kind,
  className,
}: {
  kind: "printer" | "software" | "ribbon";
  className?: string;
}) {
  if (kind === "ribbon") {
    return (
      <svg
        viewBox="0 0 240 200"
        role="img"
        aria-label="Ribbon de transferencia térmica"
        className={cn("h-auto w-full max-w-xs", className)}
      >
        {/* Two spools joined by the ink ribbon. */}
        <rect
          x={40}
          y={92}
          width={160}
          height={16}
          rx={3}
          className="fill-foreground/80"
        />
        {[60, 180].map((cx) => (
          <g key={cx}>
            <circle
              cx={cx}
              cy={100}
              r={42}
              className="fill-card stroke-border"
              strokeWidth={2}
            />
            <circle cx={cx} cy={100} r={30} className="fill-foreground/80" />
            <circle
              cx={cx}
              cy={100}
              r={12}
              className="fill-brand/20 stroke-brand"
              strokeWidth={2}
            />
          </g>
        ))}
      </svg>
    );
  }
  if (kind === "printer") {
    // A desktop thermal label printer: domed clamshell lid with the label
    // roll showing through its window, labels feeding out the front.
    return (
      <svg
        viewBox="0 0 240 200"
        role="img"
        aria-label="Impresora térmica de etiquetas"
        className={cn("h-auto w-full max-w-xs", className)}
      >
        {/* Base */}
        <rect
          x={36}
          y={104}
          width={168}
          height={62}
          rx={14}
          className="fill-card stroke-border"
          strokeWidth={2}
        />
        {[60, 180].map((x) => (
          <rect
            key={x}
            x={x - 10}
            y={164}
            width={20}
            height={6}
            rx={3}
            className="fill-foreground/30"
          />
        ))}
        {/* Clamshell lid */}
        <path
          d="M36 112 V84 Q36 34 120 34 Q204 34 204 84 V112 Z"
          className="fill-card stroke-border"
          strokeWidth={2}
        />
        <line
          x1={36}
          y1={112}
          x2={204}
          y2={112}
          className="stroke-border"
          strokeWidth={2}
        />
        {/* Window with the label roll inside */}
        <rect
          x={78}
          y={50}
          width={84}
          height={50}
          rx={12}
          className="fill-brand/10 stroke-brand/40"
          strokeWidth={1.5}
        />
        <circle
          cx={120}
          cy={75}
          r={19}
          className="fill-paper stroke-brand/60"
          strokeWidth={2}
        />
        <circle cx={120} cy={75} r={7} className="fill-brand/30" />
        {/* Status light and feed button */}
        <circle cx={182} cy={128} r={5} className="fill-brand" />
        <rect
          x={172}
          y={142}
          width={20}
          height={8}
          rx={4}
          className="fill-muted stroke-border"
          strokeWidth={1.5}
        />
        {/* The label coming out from under the front slot's lip */}
        <g className="settle">
          <rect
            x={86}
            y={125}
            width={68}
            height={43}
            rx={3}
            className="fill-paper stroke-paper-foreground/15"
            strokeWidth={1.5}
          />
          <rect
            x={92}
            y={130}
            width={56}
            height={34}
            rx={5}
            className="fill-paper stroke-brand"
            strokeWidth={2}
          />
          {[0, 4, 7, 12, 15, 20, 24, 27, 32, 36].map((x, i) => (
            <rect
              key={x}
              x={100 + x}
              y={135}
              width={i % 3 === 0 ? 3 : 1.5}
              height={17}
              className="fill-paper-foreground/80"
            />
          ))}
          <rect
            x={100}
            y={156}
            width={24}
            height={3}
            rx={1.5}
            className="fill-paper-foreground/30"
          />
        </g>
        <rect
          x={78}
          y={122}
          width={84}
          height={6}
          rx={3}
          className="fill-foreground/70"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 240 200"
      role="img"
      aria-label="Software DinLabel"
      className={cn("h-auto w-full max-w-xs", className)}
    >
      <rect
        x={20}
        y={30}
        width={200}
        height={140}
        rx={12}
        className="fill-card stroke-border"
        strokeWidth={2}
      />
      <line
        x1={20}
        y1={54}
        x2={220}
        y2={54}
        className="stroke-border"
        strokeWidth={2}
      />
      <circle cx={36} cy={42} r={4} className="fill-brand" />
      <circle cx={50} cy={42} r={4} className="fill-brand-2" />
      <rect
        x={60}
        y={74}
        width={120}
        height={76}
        rx={8}
        className="settle fill-brand/10 stroke-brand"
        strokeWidth={2}
      />
      {[0, 6, 10, 18, 22, 30, 36, 40, 48, 54, 58, 66, 72, 78, 84, 90].map(
        (x, i) => (
          <rect
            key={x}
            x={74 + x}
            y={88}
            width={i % 3 === 0 ? 4 : 2}
            height={36}
            className="fill-foreground/80"
          />
        ),
      )}
      <rect
        x={74}
        y={130}
        width={60}
        height={6}
        rx={3}
        className="fill-muted-foreground/40"
      />
    </svg>
  );
}
