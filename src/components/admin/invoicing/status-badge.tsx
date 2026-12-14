import type { Tone } from "@/lib/invoicing/month-view";
import { cn } from "@/lib/utils";

const TONE: Record<Tone, string> = {
  ok: "border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  neutral: "bg-muted text-muted-foreground border-transparent",
  warn: "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  error: "border-destructive/30 bg-destructive/10 text-destructive",
};
const DOT: Record<Tone, string> = {
  ok: "bg-emerald-500",
  neutral: "bg-muted-foreground/60",
  warn: "bg-amber-500",
  error: "bg-destructive",
};

/** An invoice state as a small pill with a dot (color is never alone). */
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
