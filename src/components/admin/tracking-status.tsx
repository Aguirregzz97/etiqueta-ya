"use client";

import {
  FlaskConicalIcon,
  RefreshCwIcon,
  ScanLineIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SIMULATED_SCANS, trackingStatusText } from "@/lib/shipping/tracking";
import {
  simulateScan,
  syncTracking,
  type SyncResult,
} from "@/lib/shipping/tracking-actions";
import { cn } from "@/lib/utils";

export interface TrackingView {
  /** "Enviado" or "Entregado": what Estafeta's next scan does. */
  waitingFor: string | null;
  /** "Recolectado · Monterrey · hace 2 h". */
  lastScan: string | null;
  /** An Estafeta problem ("Devuelto"), or no scan for days. */
  warning: string | null;
}

/**
 * Orders Estafeta tracks: instead of the next-step button, what moves them
 * (the next scan), the latest scan, a warning when something's off, and
 * "Sincronizar con Estafeta" to ask Envia now.
 */
export function TrackingStatus({
  orderId,
  view,
  simulate = false,
}: {
  orderId: string;
  view: TrackingView;
  /** Staging and local: "Simular escaneo" to try it without Envia. */
  simulate?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const act = (call: () => Promise<SyncResult>) =>
    start(async () => {
      const r = await call();
      setMessage({ ok: r.ok, text: r.message });
      router.refresh();
    });
  return (
    <div className="space-y-2.5" data-testid="tracking-status">
      <div className="bg-muted/50 space-y-1.5 rounded-xl px-3 py-2.5 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <ScanLineIcon
            aria-hidden
            className="text-brand-ink size-4 shrink-0"
          />
          {view.waitingFor
            ? `Automático: pasa a ${view.waitingFor} cuando Estafeta escanee el paquete.`
            : "Estafeta sigue este envío."}
        </p>
        <p className="text-muted-foreground pl-6">
          {view.lastScan
            ? `Último escaneo: ${view.lastScan}`
            : "Aún sin escaneos de Estafeta."}
        </p>
      </div>
      {view.warning ? (
        <p
          className="text-destructive flex items-start gap-2 text-sm"
          role="status"
        >
          <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {view.warning}
        </p>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        disabled={pending}
        data-testid="tracking-sync"
        onClick={() => act(() => syncTracking(orderId))}
      >
        <RefreshCwIcon
          data-icon="inline-start"
          className={cn(pending && "motion-safe:animate-spin")}
        />
        {pending ? "Consultando…" : "Sincronizar con Estafeta"}
      </Button>
      {simulate ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground w-full border border-dashed"
                disabled={pending}
                data-testid="tracking-simulate"
              />
            }
          >
            <FlaskConicalIcon data-icon="inline-start" />
            Simular escaneo (solo pruebas)
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                Como si Estafeta lo enviara. No existe en producción.
              </DropdownMenuLabel>
              {SIMULATED_SCANS.map((s) => (
                <DropdownMenuItem
                  key={s}
                  onClick={() => act(() => simulateScan(orderId, s))}
                >
                  {trackingStatusText(s)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {message ? (
        <p
          className={cn(
            "text-xs",
            message.ok ? "text-muted-foreground" : "text-destructive",
          )}
          role={message.ok ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
