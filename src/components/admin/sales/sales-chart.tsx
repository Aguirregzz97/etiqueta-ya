"use client";

import { TableIcon } from "lucide-react";
import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { useReducedMotion } from "./count-up";

const config = {
  current: { label: "Este periodo", color: "var(--chart-1)" },
  previous: { label: "Periodo anterior", color: "var(--chart-2)" },
} satisfies ChartConfig;

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

/** "$12k", "$950": short ticks for the one y-axis. */
function shortMxn(value: number): string {
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `$${Math.round(value)}`;
}

/** Four even steps up to a round top (1, 2, 2.5 or 5 × 10ⁿ per step). */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 250, 500, 750, 1000];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= raw) ??
    10 * power;
  return [0, 1, 2, 3, 4].map((i) => i * step);
}

export interface SalesPoint {
  label: string;
  /** MXN, IVA included. */
  current: number;
  orders: number;
  /** null past the previous period's end. */
  previous: number | null;
}

/**
 * Sales per day (or month): this period as columns, the previous one as a
 * dashed gray line on the same axis. Hover for the day's numbers; "Ver
 * tabla" shows the same data as a table.
 */
export function SalesChart({
  data,
  bucket,
  extraPrevious = 0,
}: {
  data: SalesPoint[];
  bucket: "day" | "month";
  /** Previous-period days (months) past this one's length. */
  extraPrevious?: number;
}) {
  const [table, setTable] = useState(false);
  const reduced = useReducedMotion();
  const empty = data.every((d) => d.current === 0 && !d.previous);
  const unit = bucket === "day" ? "Día" : "Mes";
  const ticks = niceTicks(
    Math.max(...data.map((d) => Math.max(d.current, d.previous ?? 0))),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">
          Ventas por {bucket === "day" ? "día" : "mes"}
        </h2>
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2.5 rounded-sm"
              style={{ background: "var(--chart-1)" }}
            />
            Este periodo
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5">
            <span
              aria-hidden
              className="w-4 border-t-2 border-dashed"
              style={{ borderColor: "var(--chart-2)" }}
            />
            Periodo anterior
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={table}
            onClick={() => setTable((t) => !t)}
          >
            <TableIcon data-icon="inline-start" />
            {table ? "Ver gráfica" : "Ver tabla"}
          </Button>
        </div>
      </div>
      {empty ? (
        <p className="text-muted-foreground flex h-56 items-center justify-center text-sm">
          Sin ventas en este periodo
        </p>
      ) : table ? (
        <div className="max-h-72 overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground text-left text-xs">
              <tr>
                <th className="px-3 py-2 font-medium">{unit}</th>
                <th className="px-3 py-2 text-right font-medium">Ventas</th>
                <th className="px-3 py-2 text-right font-medium">Pedidos</th>
                <th className="px-3 py-2 text-right font-medium">
                  Periodo anterior
                </th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {data.map((d) => (
                <tr key={d.label}>
                  <td className="px-3 py-1.5">{d.label}</td>
                  <td className="px-3 py-1.5 text-right">
                    {mxn.format(d.current)}
                  </td>
                  <td className="px-3 py-1.5 text-right">{d.orders}</td>
                  <td className="text-muted-foreground px-3 py-1.5 text-right">
                    {d.previous === null ? "—" : mxn.format(d.previous)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <ComposedChart data={data} margin={{ left: 4, right: 4, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={16}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={52}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]]}
              tickFormatter={shortMxn}
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              content={
                <ChartTooltipContent
                  formatter={(value, name, item) =>
                    value === null || value === undefined ? null : (
                      <div className="flex w-full items-center justify-between gap-4">
                        <span className="text-muted-foreground">
                          {name === "current" ? "Ventas" : "Periodo anterior"}
                        </span>
                        <span className="font-medium tabular-nums">
                          {mxn.format(Number(value))}
                          {name === "current"
                            ? ` · ${item.payload.orders} ${item.payload.orders === 1 ? "pedido" : "pedidos"}`
                            : ""}
                        </span>
                      </div>
                    )
                  }
                />
              }
            />
            <Bar
              dataKey="current"
              fill="var(--color-current)"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={!reduced}
              animationDuration={450}
              animationEasing="ease-out"
            />
            <Line
              dataKey="previous"
              type="monotone"
              stroke="var(--color-previous)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={!reduced}
              animationDuration={450}
              animationEasing="ease-out"
            />
          </ComposedChart>
        </ChartContainer>
      )}
      {extraPrevious > 0 && !empty ? (
        <p className="text-muted-foreground text-xs">
          El periodo anterior tiene {extraPrevious}{" "}
          {bucket === "day"
            ? extraPrevious === 1
              ? "día más"
              : "días más"
            : extraPrevious === 1
              ? "mes más"
              : "meses más"}
          , incluido en los totales.
        </p>
      ) : null}
    </div>
  );
}
