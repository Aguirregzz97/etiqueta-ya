import type { StepArt } from "@/lib/label-kinds";
import { cn } from "@/lib/utils";

/** Small line drawings for "how it's made"; same stroke style as the site art. */
export function KindStepArt({
  art,
  className,
}: {
  art: StepArt;
  className?: string;
}) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg
      viewBox="0 0 64 40"
      aria-hidden
      className={cn("text-brand-ink h-10 w-16", className)}
    >
      {art === "upload" ? (
        <>
          <rect
            x="18"
            y="6"
            width="28"
            height="28"
            rx="3"
            className="fill-brand/10"
            {...common}
          />
          <path d="M32 26V14M27 19l5-5 5 5" {...common} />
        </>
      ) : art === "big-sheet" ? (
        <>
          <rect
            x="20"
            y="3"
            width="24"
            height="34"
            rx="1.5"
            className="fill-paper stroke-paper-foreground/40"
            {...common}
          />
          {[0, 1, 2, 3].map((r) =>
            [0, 1].map((c) => (
              <rect
                key={`${r}${c}`}
                x={23 + c * 10}
                y={6 + r * 7.5}
                width="8"
                height="6"
                rx="2"
                className="fill-brand/25"
                stroke="none"
              />
            )),
          )}
        </>
      ) : art === "cutter" ? (
        <>
          <rect
            x="14"
            y="8"
            width="36"
            height="24"
            rx="6"
            className="fill-brand/10"
            {...common}
            strokeDasharray="3 2.5"
          />
          <path d="M44 4l-6 6M38 4l6 6" {...common} />
        </>
      ) : art === "per-sheet" ? (
        <>
          <rect
            x="20"
            y="3"
            width="24"
            height="34"
            rx="1.5"
            className="fill-paper stroke-paper-foreground/40"
            {...common}
          />
          {[0, 1, 2, 3, 4, 5].map((r) =>
            [0, 1, 2].map((c) => (
              <rect
                key={`${r}${c}`}
                x={22.5 + c * 6.6}
                y={5.5 + r * 5.2}
                width="5.6"
                height="4.2"
                rx="0.8"
                className="fill-brand/25"
                stroke="none"
              />
            )),
          )}
        </>
      ) : (
        <>
          <rect
            x="12"
            y="16"
            width="40"
            height="16"
            rx="3"
            className="fill-brand/10"
            {...common}
          />
          <rect
            x="20"
            y="4"
            width="24"
            height="16"
            rx="1"
            className="fill-paper stroke-paper-foreground/40"
            {...common}
          />
          <rect
            x="20"
            y="26"
            width="24"
            height="10"
            rx="1"
            className="fill-paper stroke-paper-foreground/40"
            {...common}
          />
        </>
      )}
    </svg>
  );
}
