import { CheckIcon } from "lucide-react";
import type { TimelineStep } from "@/lib/orders/timeline";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Monterrey",
});

/**
 * The order's path through the stages, with the date each was reached.
 * Shared by the admin status card and the customer's order page; `details`
 * adds a line under a step (the admin shows who moved it and the email).
 */
export function OrderTimeline({
  steps,
  details,
}: {
  steps: TimelineStep[];
  details?: (step: TimelineStep) => React.ReactNode;
}) {
  return (
    <ol data-testid="stage-stepper" className="relative">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li
            key={step.stage}
            aria-current={step.state === "current" ? "step" : undefined}
            className="relative flex gap-3 pb-5 last:pb-0"
          >
            {!last ? (
              <span
                aria-hidden
                className={cn(
                  "absolute top-6 bottom-0 left-[11px] w-0.5 rounded-full",
                  step.state === "done" ? "bg-brand/60" : "bg-border",
                )}
              />
            ) : null}
            <span
              aria-hidden
              className={cn(
                "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2",
                step.state === "done" &&
                  "bg-primary border-primary text-primary-foreground",
                step.state === "current" &&
                  "border-brand bg-background ring-brand/20 ring-4",
                step.state === "todo" && "border-border bg-background",
              )}
            >
              {step.state === "done" ? (
                <CheckIcon className="size-3.5" strokeWidth={3} />
              ) : step.state === "current" ? (
                <span className="bg-brand size-2 rounded-full" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <p
                  className={cn(
                    "text-sm",
                    step.state === "todo"
                      ? "text-muted-foreground"
                      : "font-medium",
                    step.state === "current" && "text-brand-ink",
                  )}
                >
                  {step.label}
                  {step.state === "done" ? (
                    <span className="sr-only"> (completado)</span>
                  ) : null}
                </p>
                {step.at ? (
                  <time
                    dateTime={step.at.toISOString()}
                    className="text-muted-foreground text-xs tabular-nums"
                  >
                    {dateFormat.format(step.at)}
                  </time>
                ) : null}
              </div>
              {details?.(step)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
