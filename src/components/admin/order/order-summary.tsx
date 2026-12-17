import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  SECTION_NAME,
  type Overview,
  type Status,
  type Tone,
} from "@/lib/orders/overview";
import { cn } from "@/lib/utils";

export const toneText: Record<Tone, string> = {
  ok: "text-success",
  neutral: "text-muted-foreground",
  warn: "text-warning",
  error: "text-destructive",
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
              // Presses like the Button (0.97, 160 ms ease-out).
              className="focus-visible:ring-ring block rounded-full transition-[scale,opacity] duration-160 ease-out outline-none hover:opacity-80 focus-visible:ring-2 active:scale-[0.97]"
            >
              <StatusBadge text={chip.text} tone={chip.tone} />
            </a>
          </li>
        ))}
      </ul>
      {overview.alerts.length > 0 ? (
        <div className="border-t pt-3">
          <h2 className="mb-2 text-sm font-semibold">
            Avisos{" "}
            <span className="text-muted-foreground font-normal tabular-nums">
              · {overview.alerts.length}
            </span>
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
                  Ir a {SECTION_NAME[alert.section]}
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
 * One of the page's numbered sections (1 Impresión, 2 Envío…), with its
 * status beside the title when it needs attention; `id` is the anchor the
 * summary links to.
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
        {/* Only what needs attention: the summary's chips already say the
            rest, and the section's own content says it in full. */}
        {status && (status.tone === "warn" || status.tone === "error") ? (
          <p className={cn("text-sm font-medium", toneText[status.tone])}>
            {status.text}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
