import { useId } from "react";
import { cn } from "@/lib/utils";

interface StepCardProps {
  step: number;
  title: string;
  children: React.ReactNode;
  className?: string;
}

/** A numbered group of configurator options, styled like "Cómo funciona". */
export function StepCard({ step, title, children, className }: StepCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "reveal bg-card space-y-5 rounded-2xl border p-5 sm:p-6",
        className,
      )}
    >
      <header className="flex items-center gap-3">
        <span
          aria-hidden
          className="bg-brand/10 text-brand-ink inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums"
        >
          {step}
        </span>
        <h2 id={titleId} className="text-base font-semibold tracking-tight">
          {title}
        </h2>
      </header>
      {children}
    </section>
  );
}
