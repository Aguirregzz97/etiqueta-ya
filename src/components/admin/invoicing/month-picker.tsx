import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { MonthMark } from "@/lib/invoicing/month-view";
import { monthAbbr } from "@/lib/invoicing/period";
import { cn } from "@/lib/utils";

const MARK_TEXT: Record<MonthMark, string> = {
  current: "en curso",
  attention: "pendiente",
  done: "facturado",
  accountant: "contador",
  empty: "sin ventas",
};

/**
 * A year switcher and that year's 12 months, each with what it needs:
 * ▲ something to do, ✓ all invoiced, "en curso", "contador" (the
 * accountant's global), "sin ventas". Months still to come can't be
 * picked. Wraps instead of scrolling.
 */
export function MonthPicker({
  year,
  months,
  selected,
  previousYearHref,
  nextYearHref,
}: {
  year: number;
  /** The year's months; mark null for months still to come. */
  months: { month: string; mark: MonthMark | null }[];
  selected: string;
  previousYearHref: string;
  nextYearHref: string | null;
}) {
  return (
    <nav aria-label="Mes" className="space-y-3">
      <div className="flex items-center gap-1">
        <Link
          href={previousYearHref}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          aria-label={`Año ${year - 1}`}
        >
          <ChevronLeftIcon />
        </Link>
        <span className="min-w-14 text-center font-semibold tabular-nums">
          {year}
        </span>
        {nextYearHref ? (
          <Link
            href={nextYearHref}
            className={buttonVariants({ variant: "ghost", size: "icon" })}
            aria-label={`Año ${year + 1}`}
          >
            <ChevronRightIcon />
          </Link>
        ) : (
          <span className="size-8" />
        )}
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {months.map(({ month, mark }) => {
          const active = month === selected;
          const name = monthAbbr(month);
          if (!mark)
            return (
              <li
                key={month}
                className="text-muted-foreground/60 flex min-h-12 items-center rounded-xl border border-dashed px-3 text-sm"
              >
                {name}
              </li>
            );
          return (
            <li key={month}>
              <Link
                href={`/admin/facturacion?mes=${month}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // Presses like the Button (0.97, 160 ms ease-out).
                  "focus-visible:ring-ring flex min-h-12 flex-col justify-center rounded-xl border px-3 py-1.5 text-sm leading-tight transition-[scale,background-color] duration-160 ease-out outline-none focus-visible:ring-2 active:scale-[0.97]",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card hover:bg-muted",
                  !active && mark === "empty" && "text-muted-foreground",
                )}
              >
                <span className="flex items-center gap-1.5 font-medium">
                  {name}
                  {mark === "attention" ? (
                    <TriangleAlertIcon
                      aria-hidden
                      className={cn("size-3.5", !active && "text-warning")}
                    />
                  ) : mark === "done" ? (
                    <CheckIcon
                      aria-hidden
                      className={cn("size-3.5", !active && "text-success")}
                    />
                  ) : null}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    // Full white on the selected month: 80 % fell below AA in dark mode.
                    active
                      ? "text-primary-foreground"
                      : "text-muted-foreground",
                    !active && mark === "attention" && "text-warning",
                  )}
                >
                  {MARK_TEXT[mark]}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
