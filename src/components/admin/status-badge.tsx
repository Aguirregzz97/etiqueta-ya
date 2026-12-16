import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

const TONE: Record<Tone, string> = {
  ok: "border-success/25 bg-success-soft text-success",
  neutral: "bg-muted text-muted-foreground border-transparent",
  warn: "border-warning/40 bg-warning-soft text-warning",
  error: "border-destructive/30 bg-destructive/10 text-destructive",
};
const DOT: Record<Tone, string> = {
  ok: "bg-success",
  neutral: "bg-muted-foreground/60",
  warn: "bg-warning",
  error: "bg-destructive",
};

/**
 * A state as a small pill with a dot (color is never alone): the admin's
 * one status pill (order summary, Facturación).
 */
export function StatusBadge({
  text,
  tone,
  wrap = false,
  className,
}: {
  text: string;
  tone: Tone;
  /** Long text (an error) wraps instead of being cut. */
  wrap?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 border px-2 py-0.5 text-xs font-medium",
        wrap ? "rounded-lg text-pretty" : "rounded-full",
        TONE[tone],
        className,
      )}
      title={wrap ? undefined : text}
    >
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])}
      />
      <span className={wrap ? undefined : "truncate"}>{text}</span>
    </span>
  );
}
