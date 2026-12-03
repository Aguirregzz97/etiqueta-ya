import { CheckIcon } from "lucide-react";
import { MAIN_STAGES, STAGE_LABEL, type Stage } from "@/lib/orders/stages";
import { cn } from "@/lib/utils";

/** Nuevo → En producción → Listo para recoger → Entregado (or "Reembolsado"). */
export function StageStepper({ stage }: { stage: Stage }) {
  if (stage === "refunded") {
    return (
      <p data-testid="stage-stepper" className="text-destructive font-medium">
        {STAGE_LABEL.refunded}
      </p>
    );
  }
  const current = MAIN_STAGES.indexOf(stage);
  return (
    <ol
      data-testid="stage-stepper"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
    >
      {MAIN_STAGES.map((s, i) => (
        <li
          key={s}
          aria-current={i === current ? "step" : undefined}
          className={cn(
            "flex items-center gap-1.5",
            i < current && "text-muted-foreground",
            i === current && "text-brand font-semibold",
            i > current && "text-muted-foreground/60",
          )}
        >
          {i < current ? <CheckIcon className="size-4" aria-hidden /> : null}
          {STAGE_LABEL[s]}
          {i < MAIN_STAGES.length - 1 ? (
            <span aria-hidden className="text-muted-foreground/60 ml-1">
              →
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
