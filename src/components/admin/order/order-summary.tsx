import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Overview, Status, Tone } from "@/lib/orders/overview";
import { cn } from "@/lib/utils";

export const toneText: Record<Tone, string> = {
  ok: "text-emerald-700 dark:text-emerald-400",
  neutral: "text-muted-foreground",
  warn: "text-amber-700 dark:text-amber-400",
  error: "text-destructive",
};
const toneDot: Record<Tone, string> = {
  ok: "bg-emerald-500",
  neutral: "bg-muted-foreground/50",
  warn: "bg-amber-500",
  error: "bg-destructive",
};

/**
 * The order at a glance, under its header: where it is (stage, delivery,
 * print, guía, factura), each linking to its section, and every warning of
 * the order in one list ("Avisos"), errors first.
 */
export function OrderSummary({ overview }: { overview: Overview }) {
  const chips = [
    overview.stage,
    overview.delivery,
    overview.print,
    overview.shipping,
    overview.invoice,
  ].filter((s): s is Status => s !== null);
  return (
    <section
      aria-label="Resumen del pedido"
      className="bg-card space-y-3 rounded-2xl border p-4"
      data-testid="order-summary"
    >
      <ul className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <li key={chip.text}>
            <a
              href={`#${chip.section}`}
              className="hover:bg-accent inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
            >
              <span
                aria-hidden
                className={cn("size-1.5 rounded-full", toneDot[chip.tone])}
              />
              <span
                className={chip.tone === "neutral" ? "" : toneText[chip.tone]}
              >
                {chip.text}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {overview.alerts.length > 0 ? (
        <div className="border-t pt-3">
          <h2 className="mb-2 text-sm font-semibold">
            Avisos ({overview.alerts.length})
          </h2>
          <ul className="space-y-1.5 text-sm" data-testid="order-alerts">
            {overview.alerts.map((alert, i) => (
              // Two alerts can read the same: the position tells them apart.
              <li key={i} className="flex items-start gap-2">
                <AlertIcon tone={alert.tone} />
                <span className="min-w-0 flex-1 text-pretty">{alert.text}</span>
                <a
                  href={`#${alert.section}`}
                  className="text-brand-ink shrink-0 text-xs font-medium hover:underline"
                >
                  Ver
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function AlertIcon({ tone }: { tone: "warn" | "error" }) {
  const Icon = tone === "error" ? CircleAlertIcon : TriangleAlertIcon;
  return (
    <Icon
      aria-label={tone === "error" ? "Error" : "Aviso"}
      className={cn("mt-0.5 size-4 shrink-0", toneText[tone])}
    />
  );
}

/**
 * One of the page's numbered sections (1 Imprimir, 2 Enviar…), with its
 * status beside the title; `id` is the anchor the summary links to.
 */
export function OrderSection({
  id,
  number,
  title,
  status,
  testId,
  children,
}: {
  id: string;
  number: number;
  title: string;
  status?: Status | null;
  testId?: string;
  children: ReactNode;
}) {
  const headingId = `${id}-titulo`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="bg-card scroll-mt-24 rounded-2xl border p-5"
      data-testid={testId}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2
          id={headingId}
          className="flex items-center gap-2.5 text-base font-semibold"
        >
          <span
            aria-hidden
            className="bg-primary text-primary-foreground grid size-6 place-items-center rounded-full text-xs tabular-nums"
          >
            {number}
          </span>
          {title}
        </h2>
        {status ? (
          <p className={cn("text-sm font-medium", toneText[status.tone])}>
            {status.text}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
