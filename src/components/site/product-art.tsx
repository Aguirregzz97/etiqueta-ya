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
    return (
      <svg
        viewBox="0 0 240 200"
        role="img"
        aria-label="Impresora térmica compacta"
        className={cn("h-auto w-full max-w-xs", className)}
      >
        <rect
          x={30}
          y={60}
          width={180}
          height={110}
          rx={18}
          className="fill-card stroke-border"
          strokeWidth={2}
        />
        <rect
          x={60}
          y={40}
          width={120}
          height={30}
          rx={8}
          className="fill-muted stroke-border"
          strokeWidth={2}
        />
        <rect
          x={70}
          y={150}
          width={100}
          height={8}
          rx={4}
          className="fill-foreground/70"
        />
        <rect
          x={78}
          y={156}
          width={84}
          height={40}
          rx={4}
          className="settle fill-brand/15 stroke-brand"
          strokeWidth={2}
        />
        <circle cx={185} cy={85} r={6} className="fill-brand" />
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
