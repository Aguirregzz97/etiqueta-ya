import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { labelKind } from "@/lib/label-kinds";
import type { LabelKind } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The top of a label page: name, promise, what it's for and a link to the
 * other kind. `compact` (editing or reordering a line) keeps the title and
 * one "how" line. The steps live on the home page.
 */
export function LabelKindIntro({
  kind,
  compact = false,
  className,
}: {
  kind: LabelKind;
  compact?: boolean;
  className?: string;
}) {
  const k = labelKind(kind);
  const other = labelKind(kind === "digital" ? "laser" : "digital");
  return (
    <header className={cn("space-y-4", className)}>
      <div className="space-y-2">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
          {k.name}
        </h1>
        <p className="text-muted-foreground max-w-2xl text-lg text-pretty">
          {compact ? k.how : k.promise}
        </p>
      </div>
      {compact ? null : (
        <>
          {/* Plain labels, not links: they sit above the designer, and
              leaving would lose a design in progress (the home page's
              cards link to the use pages). */}
          <ul className="flex flex-wrap gap-1.5" aria-label="Ideal para">
            {k.uses.map(({ label, icon: Icon }) => (
              <li
                key={label}
                className="bg-card inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm"
              >
                <Icon className="text-brand-ink size-3.5" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <div className="text-muted-foreground space-y-1 text-sm">
            <p>
              {k.other.question}{" "}
              <Link
                href={k.other.link}
                className="text-brand-ink inline-flex items-center gap-1 font-medium hover:underline"
              >
                Mira las {other.name.toLowerCase()}
                <ArrowRightIcon className="size-3.5" aria-hidden />
              </Link>
            </p>
            {kind === "laser" ? (
              <p>
                ¿Prefieres imprimirlas tú?{" "}
                <Link
                  href="/hojas-laser"
                  className="text-brand-ink inline-flex items-center gap-1 font-medium hover:underline"
                >
                  Compra hojas en blanco
                  <ArrowRightIcon className="size-3.5" aria-hidden />
                </Link>
              </p>
            ) : null}
          </div>
        </>
      )}
    </header>
  );
}
