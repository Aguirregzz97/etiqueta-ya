import { KindStepArt } from "@/components/site/kind-step-art";
import type { LabelKindInfo } from "@/lib/label-kinds";

/** One kind's three steps, each with its small drawing (home, use pages). */
export function KindSteps({
  info,
  title = info.name,
}: {
  info: LabelKindInfo;
  /** null: no heading (the page already names the kind). */
  title?: string | null;
}) {
  return (
    <div className="space-y-4">
      {title ? (
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      ) : null}
      <ol className="grid gap-3 sm:grid-cols-3">
        {info.steps.map((step, i) => (
          // Phones: a compact numbered list; cards with drawings from sm.
          <li
            key={step.title}
            className="sm:bg-card text-sm sm:rounded-xl sm:border sm:p-3"
          >
            <KindStepArt art={step.art} className="hidden sm:block" />
            <p className="font-medium sm:mt-1">
              <span className="bg-brand text-background mr-1.5 inline-grid size-5 place-items-center rounded-full text-xs">
                {i + 1}
              </span>
              {step.title}
            </p>
            <p className="text-muted-foreground mt-0.5 pl-6.5 sm:pl-0">
              {step.text}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
