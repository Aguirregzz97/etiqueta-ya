import type { Scan } from "@/lib/shipping/tracking-server";
import { trackingStatusText } from "@/lib/shipping/tracking";

const when = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Monterrey",
});

/**
 * The carrier's scans of the order's package, newest first (Estafeta,
 * through Envia's webhook), under the order page's "Enviado" step.
 */
export function CarrierScans({ scans }: { scans: Scan[] }) {
  return (
    <ol
      className="border-border mt-2 space-y-2 border-l pl-3 text-xs"
      data-testid="carrier-scans"
      aria-label="Movimientos del paquete"
    >
      {scans.map((s, i) => (
        <li key={s.id} className={i === 0 ? "" : "text-muted-foreground"}>
          <p className={i === 0 ? "font-medium" : undefined}>
            {trackingStatusText(s.status)}
            {s.location ? ` · ${s.location}` : ""}
          </p>
          <time
            dateTime={s.at.toISOString()}
            className="text-muted-foreground tabular-nums"
          >
            {when.format(s.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
