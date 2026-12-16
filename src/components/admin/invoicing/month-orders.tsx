"use client";

import { ArrowRightIcon, DownloadIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Category, RowState } from "@/lib/invoicing/month-view";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/admin/status-badge";

export interface MonthRow {
  id: string;
  label: string;
  day: string;
  total: string;
  state: RowState;
}

const CARDS: {
  category: Category;
  title: string;
  accent: string;
}[] = [
  { category: "own", title: "Facturas propias", accent: "bg-success" },
  {
    category: "global",
    title: "En la global",
    accent: "bg-muted-foreground/60",
  },
  { category: "todo", title: "Por facturar", accent: "bg-warning" },
  { category: "problem", title: "Con problema", accent: "bg-destructive" },
];

/**
 * The month's delivered orders: one card per kind of invoicing (a filter
 * for the table), then the table with each order's state, its own
 * invoice's files, or a link to fix it on the order page.
 */
export function MonthOrders({
  rows,
  totals,
}: {
  rows: MonthRow[];
  totals: Record<Category, { orders: number; total: string }>;
}) {
  const [filter, setFilter] = useState<Category | null>(null);
  const shown = filter ? rows.filter((r) => r.state.category === filter) : rows;

  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CARDS.map((c) => {
          const t = totals[c.category];
          const active = filter === c.category;
          return (
            <li key={c.category}>
              <button
                type="button"
                aria-pressed={active}
                disabled={t.orders === 0}
                onClick={() => setFilter(active ? null : c.category)}
                className={cn(
                  "bg-card focus-visible:ring-ring flex h-full w-full flex-col gap-1 rounded-2xl border p-4 text-left outline-none focus-visible:ring-2 disabled:opacity-50",
                  "enabled:hover:bg-muted transition-colors",
                  active && "border-primary ring-primary ring-1",
                )}
                data-testid={`invoicing-filter-${c.category}`}
              >
                <span className="text-muted-foreground flex items-center gap-2 text-sm">
                  <span
                    aria-hidden
                    className={cn("size-2 rounded-full", c.accent)}
                  />
                  {c.title}
                </span>
                <span className="text-2xl font-semibold tabular-nums">
                  {t.orders}
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {t.total}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="bg-card rounded-2xl border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="font-semibold">
            {filter
              ? CARDS.find((c) => c.category === filter)!.title
              : "Pedidos entregados"}{" "}
            <span className="text-muted-foreground font-normal">
              · {shown.length}
            </span>
          </h2>
          {filter ? (
            <button
              type="button"
              onClick={() => setFilter(null)}
              className="text-brand-ink text-sm font-medium hover:underline"
            >
              Ver todos
            </button>
          ) : null}
        </div>
        <table className="w-full text-sm" data-testid="invoicing-table">
          <thead className="text-muted-foreground border-b text-left text-xs max-sm:sr-only">
            <tr>
              <th className="px-4 py-2 font-medium">Pedido</th>
              <th className="px-4 py-2 font-medium">Entregado</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
              <th className="px-4 py-2 font-medium">Factura</th>
              <th className="px-4 py-2 text-right font-medium">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r) => (
              <tr
                key={r.id}
                className="max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:gap-y-1.5 max-sm:px-4 max-sm:py-3"
              >
                <td className="sm:px-4 sm:py-2.5">
                  <Link
                    href={`/admin/pedidos/${r.id}`}
                    className="text-brand-ink font-medium hover:underline"
                  >
                    {r.label}
                  </Link>
                  <span className="text-muted-foreground sm:hidden">
                    {" "}
                    · {r.day}
                  </span>
                </td>
                <td className="text-muted-foreground max-sm:hidden sm:px-4 sm:py-2.5">
                  {r.day}
                </td>
                <td className="text-right tabular-nums sm:px-4 sm:py-2.5">
                  {r.total}
                </td>
                <td className="min-w-0 sm:max-w-72 sm:px-4 sm:py-2.5">
                  <StatusBadge text={r.state.text} tone={r.state.tone} wrap />
                </td>
                <td className="text-right sm:px-4 sm:py-2">
                  {r.state.invoiceId ? (
                    <span className="inline-flex gap-1">
                      {(["pdf", "xml"] as const).map((k) => (
                        <a
                          key={k}
                          href={`/api/facturas/${r.state.invoiceId}/factura.${k}`}
                          className={buttonVariants({
                            variant: "ghost",
                            size: "sm",
                          })}
                          aria-label={`${k.toUpperCase()} de la factura de ${r.label}`}
                        >
                          <DownloadIcon data-icon="inline-start" />
                          {k.toUpperCase()}
                        </a>
                      ))}
                    </span>
                  ) : r.state.resolve ? (
                    <Link
                      href={`/admin/pedidos/${r.id}#pago`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      Revisar factura
                      <ArrowRightIcon data-icon="inline-end" />
                    </Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
