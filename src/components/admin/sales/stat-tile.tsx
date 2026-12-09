import { EqualIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { change } from "@/lib/sales/aggregate";
import { cn } from "@/lib/utils";
import { CountUp, type CountFormat } from "./count-up";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});
const int = new Intl.NumberFormat("es-MX");

/** One headline number with its change vs the previous period. */
export function StatTile({
  label,
  value,
  previous,
  format,
  sub,
  index,
  testId,
}: {
  label: string;
  /** null: nothing to show ("—"), no comparison. */
  value: number | null;
  /** Omit for a figure without a comparison. */
  previous?: number;
  format: CountFormat;
  sub?: string;
  /** Stagger position for the entrance. */
  index: number;
  testId: string;
}) {
  const c =
    value === null || previous === undefined ? null : change(value, previous);
  const fmt = (n: number) => (format === "mxn" ? mxn.format(n) : int.format(n));
  return (
    <div
      className="bg-card sales-rise space-y-1 rounded-2xl border p-5 shadow-xs"
      style={{ "--i": index } as CSSProperties}
      data-testid={testId}
    >
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="text-3xl font-semibold tracking-tight">
        {value === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <CountUp value={value} format={format} />
        )}
      </p>
      {c ? (
        <p className="animate-in fade-in-0 fill-mode-both flex flex-wrap items-center gap-x-1.5 text-xs delay-300 duration-200">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-semibold",
              c.dir === "up" && "text-emerald-700 dark:text-emerald-400",
              c.dir === "down" && "text-destructive",
              c.dir === "same" && "text-muted-foreground",
            )}
          >
            {c.dir === "up" ? (
              <TrendingUpIcon className="size-3.5" aria-hidden />
            ) : c.dir === "down" ? (
              <TrendingDownIcon className="size-3.5" aria-hidden />
            ) : (
              <EqualIcon className="size-3.5" aria-hidden />
            )}
            {c.pct === null ? "—" : `${c.pct > 0 ? "+" : ""}${c.pct} %`}
          </span>
          <span className="text-muted-foreground">vs {fmt(previous!)}</span>
        </p>
      ) : null}
      {sub ? <p className="text-muted-foreground text-xs">{sub}</p> : null}
    </div>
  );
}
