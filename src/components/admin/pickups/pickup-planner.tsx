"use client";

import { CalendarClockIcon, PackageIcon, TruckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { scheduleLabelsPickup } from "@/lib/orders/shipment-actions";
import { orderLabel } from "@/lib/orders/types";
import {
  PICKUP_HOURS,
  pickupDayText,
  pickupDays,
  pickupText,
} from "@/lib/shipping/label";
import type { PickupLabel } from "@/lib/shipping/shipments";

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 7:00–20:00
const CARRIER: Record<string, string> = { estafeta: "Estafeta" };
const carrierName = (c: string) => CARRIER[c] ?? c;

const kg = (labels: PickupLabel[]) =>
  Math.round(
    labels.flatMap((l) => l.parcels).reduce((s, p) => s + p.weightKg, 0) * 10,
  ) / 10;
const boxes = (labels: PickupLabel[]) =>
  labels.reduce((n, l) => n + l.parcels.length, 0);

function LabelRow({
  label,
  overdue = false,
}: {
  label: PickupLabel;
  /** Waiting again because its booked day passed. */
  overdue?: boolean;
}) {
  const place = [label.address?.postalCode, label.address?.city]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="min-w-0 text-sm">
      <p className="font-medium">
        <Link
          href={`/admin/pedidos/${label.orderId}`}
          className="hover:underline"
        >
          {orderLabel(label.orderNumber)}
        </Link>
        {label.customer ? ` · ${label.customer}` : ""}
      </p>
      <p className="text-muted-foreground text-xs">
        {carrierName(label.carrier)} · {label.trackingNumber}
        {place ? ` · ${place}` : ""} · {label.parcels.length}{" "}
        {label.parcels.length === 1 ? "caja" : "cajas"}, {kg([label])} kg
      </p>
      {overdue && label.pickup ? (
        <p className="text-destructive text-xs">
          Recolección vencida ({pickupText(label.pickup)}): no pasaron.
          Prográmala de nuevo.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Labels waiting for a pickup (select, pick a day and window, book one
 * pickup for all of them) and the pickups already booked.
 */
export function PickupPlanner({
  waiting,
  booked,
  days: serverDays,
  originProblem,
}: {
  waiting: PickupLabel[];
  booked: PickupLabel[];
  /**
   * The days a pickup can be booked (the next two business days), as the
   * server saw them; the browser works them out again from its own clock
   * so a page left open past midnight never offers a passed day.
   */
  days: [string, string];
  originProblem: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(waiting.map((l) => l.id)),
  );
  // New labels (after a refresh) start selected; booked ones drop out.
  const [known, setKnown] = useState(() => waiting.map((l) => l.id).join());
  const ids = waiting.map((l) => l.id).join();
  if (ids !== known) {
    setKnown(ids);
    setSelected(new Set(waiting.map((l) => l.id)));
  }
  const [days, setDays] = useState<string[]>(serverDays);
  const [date, setDate] = useState(serverDays[0]);
  // Today's days (the page may have been open since yesterday).
  const freshDays = () => {
    const now = pickupDays(new Date());
    if (now.join() !== days.join()) {
      setDays(now);
      if (!now.includes(date)) setDate(now[0]);
    }
    return now;
  };
  const [from, setFrom] = useState<number>(PICKUP_HOURS.from);
  const [to, setTo] = useState<number>(PICKUP_HOURS.to);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const chosen = waiting.filter((l) => selected.has(l.id));
  const carriers = new Set(chosen.map((l) => l.carrier));

  // Booked pickups by day and confirmation.
  const groupKey = (l: PickupLabel) =>
    `${l.pickup!.date}|${l.pickup!.timeFrom}|${l.pickup!.timeTo}|${l.carrier}|${l.pickup!.confirmation ?? ""}`;
  const groups = new Map<string, PickupLabel[]>();
  for (const l of booked)
    groups.set(groupKey(l), [...(groups.get(groupKey(l)) ?? []), l]);
  const bookedGroups = [...groups.values()].sort((a, b) =>
    a[0].pickup!.date.localeCompare(b[0].pickup!.date),
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section
        className="bg-card space-y-4 rounded-2xl border p-5"
        data-testid="pickups-waiting"
      >
        <h2 className="flex items-center gap-2 font-semibold">
          <PackageIcon aria-hidden className="size-4" />
          Por recoger ({waiting.length})
        </h2>
        {waiting.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No hay guías esperando recolección. Genera la guía desde cada pedido
            y aparecerá aquí.
          </p>
        ) : (
          <>
            {/* Rows ruled top and bottom, not a card inside the card. */}
            <ul className="divide-y border-y">
              {waiting.map((l) => (
                <li key={l.id}>
                  <label className="hover:bg-muted/40 -mx-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-3 transition-colors">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selected.has(l.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(l.id);
                        else next.delete(l.id);
                        setSelected(next);
                      }}
                    />
                    <LabelRow label={l} overdue={!!l.pickup} />
                  </label>
                </li>
              ))}
            </ul>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                setMessage(null);
                if (!freshDays().includes(date)) {
                  setMessage({
                    tone: "error",
                    text: "Cambió el día: elige de nuevo cuándo recogen.",
                  });
                  return;
                }
                start(async () => {
                  const r = await scheduleLabelsPickup(
                    chosen.map((l) => l.id),
                    { date, timeFrom: from, timeTo: to },
                  );
                  setMessage(
                    r.ok
                      ? {
                          tone: "ok",
                          text: `Recolección programada: ${pickupText({ date, timeFrom: from, timeTo: to })}.`,
                        }
                      : { tone: "error", text: r.message },
                  );
                  // Even a partial failure booked some: show where they are.
                  router.refresh();
                });
              }}
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 text-sm font-medium">
                  <span>Día</span>
                  <Select
                    items={days.map((d) => ({
                      value: d,
                      label: pickupDayText(d),
                    }))}
                    value={date}
                    onOpenChange={(open) => {
                      if (open) freshDays();
                    }}
                    onValueChange={(v) => {
                      if (typeof v === "string") setDate(v);
                    }}
                  >
                    <SelectTrigger className="w-full" aria-label="Día">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {days.map((d) => (
                        <SelectItem key={d} value={d}>
                          {pickupDayText(d)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 text-sm font-medium">
                  <span>Desde</span>
                  <HourSelect
                    label="Desde"
                    value={from}
                    hours={HOURS}
                    onChange={setFrom}
                  />
                </div>
                <div className="space-y-1.5 text-sm font-medium">
                  <span>Hasta</span>
                  <HourSelect
                    label="Hasta"
                    value={to}
                    hours={HOURS.map((h) => h + 1)}
                    onChange={setTo}
                  />
                </div>
              </div>
              {originProblem ? (
                <p className="text-destructive text-sm">{originProblem}</p>
              ) : null}
              <Button
                type="submit"
                disabled={pending || chosen.length === 0 || !!originProblem}
                data-testid="book-pickup"
              >
                <TruckIcon data-icon="inline-start" />
                {pending
                  ? "Programando…"
                  : chosen.length === 0
                    ? "Elige al menos una guía"
                    : `Programar recolección · ${boxes(chosen)} ${boxes(chosen) === 1 ? "caja" : "cajas"}, ${kg(chosen)} kg`}
              </Button>
              {carriers.size > 1 ? (
                <p className="text-muted-foreground text-xs">
                  Son {carriers.size} paqueterías: se programa una recolección
                  por cada una.
                </p>
              ) : null}
            </form>
          </>
        )}
        {message ? (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={
              message.tone === "error"
                ? "text-destructive text-sm"
                : "text-success text-sm"
            }
          >
            {message.text}
          </p>
        ) : null}
      </section>

      <section
        className="bg-card space-y-4 rounded-2xl border p-5"
        data-testid="pickups-booked"
      >
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarClockIcon aria-hidden className="size-4" />
          Programadas
        </h2>
        {bookedGroups.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No hay recolecciones próximas.
          </p>
        ) : (
          <ul className="space-y-4">
            {bookedGroups.map((group) => {
              const p = group[0].pickup!;
              return (
                <li
                  key={groupKey(group[0])}
                  className="space-y-2 rounded-xl border p-3"
                >
                  <p className="text-sm font-medium">
                    {pickupText(p)} · {carrierName(group[0].carrier)}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {boxes(group)} {boxes(group) === 1 ? "caja" : "cajas"},{" "}
                    {kg(group)} kg
                    {p.confirmation ? ` · confirmación ${p.confirmation}` : ""}
                  </p>
                  <ul className="space-y-1.5">
                    {group.map((l) => (
                      <li key={l.id}>
                        <LabelRow label={l} />
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function HourSelect({
  label,
  value,
  hours,
  onChange,
}: {
  label: string;
  value: number;
  hours: number[];
  onChange: (hour: number) => void;
}) {
  const items = hours.map((h) => ({ value: h, label: `${h}:00` }));
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(v) => {
        if (typeof v === "number") onChange(v);
      }}
    >
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
