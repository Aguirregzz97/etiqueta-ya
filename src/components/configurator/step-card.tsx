import { CheckIcon } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";

export type StepStatus = "active" | "done" | "idle";

interface StepCardProps extends Omit<
  React.ComponentPropsWithRef<"section">,
  "title"
> {
  step: number;
  title: string;
  status: StepStatus;
  /** What the customer chose, shown in the header once the step is done. */
  summary?: string;
}

/**
 * A numbered group of configurator options. The first unfinished step is
 * "active" (brand ring); finished steps show a check and their choice.
 */
export function StepCard({
  step,
  title,
  status,
  summary,
  children,
  className,
  ...props
}: StepCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-step={step}
      data-status={status}
      className={cn(
        "reveal bg-card scroll-mt-[calc(var(--header-h)+1rem)] space-y-5 rounded-2xl border p-5 transition-[border-color,box-shadow] duration-300 sm:p-6",
        status === "active" && "border-brand/50 ring-brand/15 ring-4",
        className,
      )}
      {...props}
    >
      <header className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors duration-300",
            status === "done" && "bg-primary text-primary-foreground",
            status === "active" &&
              "bg-brand/15 text-brand-ink ring-brand/30 ring-2",
            status === "idle" && "bg-muted text-muted-foreground",
          )}
        >
          {status === "done" ? <CheckIcon className="size-4" /> : step}
        </span>
        <h2 id={titleId} className="text-base font-semibold tracking-tight">
          {title}
          {status === "done" ? <span className="sr-only"> (listo)</span> : null}
        </h2>
        {status === "done" && summary ? (
          <p className="text-muted-foreground ml-auto truncate pl-2 text-right text-xs">
            {summary}
          </p>
        ) : null}
      </header>
      {children}
    </section>
  );
}
