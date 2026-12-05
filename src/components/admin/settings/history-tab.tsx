"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { diffSettings } from "@/lib/settings/diff";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
// Type only: the server module is never bundled for the client.
import type { SettingsVersion } from "@/lib/settings/server";

const when = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

export function HistoryTab({
  history,
  limit,
  current,
  canEdit,
  onRestore,
}: {
  history: SettingsVersion[];
  limit: number;
  current: number | null;
  canEdit: boolean;
  onRestore: (id: number) => void;
}) {
  const [confirming, setConfirming] = useState<number | null>(null);
  if (history.length === 0) {
    return (
      <p className="bg-card text-muted-foreground rounded-2xl border p-6 text-sm">
        Aún no hay cambios guardados: se usan los valores iniciales.
      </p>
    );
  }
  return (
    <ol className="bg-card divide-y rounded-2xl border shadow-xs">
      {history.slice(0, limit).map((v, i) => {
        const previous = history[i + 1]?.settings ?? DEFAULT_SETTINGS;
        const changes = diffSettings(previous, v.settings);
        return (
          <li
            key={v.id}
            data-testid="history-row"
            className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div className="space-y-0.5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  Versión {v.id}
                  {v.id === current ? (
                    <Badge variant="secondary">en uso</Badge>
                  ) : null}
                  {v.invalid ? (
                    <Badge variant="destructive">
                      no cumple las reglas actuales
                    </Badge>
                  ) : null}
                  {v.restoredFrom ? (
                    <span className="text-muted-foreground font-normal">
                      · restaurada de la {v.restoredFrom}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground text-xs">
                  {when.format(v.createdAt)} ·{" "}
                  {v.createdByName ?? "Usuario eliminado"}
                </p>
              </div>
              <ul className="space-y-0.5 text-sm">
                {changes.length ? (
                  changes.map((c) => <li key={c}>{c}</li>)
                ) : (
                  <li className="text-muted-foreground">Sin cambios</li>
                )}
              </ul>
            </div>
            {canEdit && v.id !== current && !v.invalid ? (
              confirming === v.id ? (
                <div className="space-y-2 sm:max-w-56">
                  <p className="text-muted-foreground text-xs text-pretty">
                    Regresan precios y acomodo; los correos de Avisos no
                    cambian.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setConfirming(null);
                        onRestore(v.id);
                      }}
                    >
                      Sí, restaurar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirming(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirming(v.id)}
                >
                  Restaurar
                </Button>
              )
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
