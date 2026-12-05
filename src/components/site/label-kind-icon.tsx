import type { LabelKind } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * A tiny picture of each kind of custom label: digital is a free shape with
 * its magenta cut line (CutContour, like the home planilla); láser is a
 * letter sheet of standard labels.
 */
export function LabelKindIcon({
  kind,
  className,
}: {
  kind: LabelKind;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-6 shrink-0", className)}
    >
      {kind === "digital" ? (
        <>
          <ellipse cx="12" cy="12" rx="8" ry="6" className="fill-brand/20" />
          <ellipse
            cx="12"
            cy="12"
            rx="9.5"
            ry="7.5"
            fill="none"
            strokeWidth="1.25"
            strokeDasharray="2.2 1.6"
            className="stroke-cut"
          />
        </>
      ) : (
        <>
          <rect
            x="5.5"
            y="2.5"
            width="13"
            height="19"
            rx="1"
            strokeWidth="1.25"
            className="fill-background stroke-foreground/50"
          />
          {[0, 1, 2, 3, 4].map((row) =>
            [0, 1].map((col) => (
              <rect
                key={`${row}-${col}`}
                x={7.25 + col * 5}
                y={4.5 + row * 3.3}
                width="4.5"
                height="2.5"
                rx="0.5"
                className="fill-brand/30"
              />
            )),
          )}
        </>
      )}
    </svg>
  );
}
