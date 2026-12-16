"use client";

import { staffLabel } from "@/lib/label-kinds";
import { CircleAlertIcon, CheckCircle2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  restoreSettings,
  saveSettings,
  type SaveSettingsResult,
} from "@/lib/settings/actions";
import { validateSettings, type Settings } from "@/lib/settings/schema";
// Type only: the server module is never bundled for the client.
import type { SettingsVersion } from "@/lib/settings/server";
import { cn } from "@/lib/utils";
import { AvisosTab } from "./avisos-tab";
import { EnvioTab } from "./envio-tab";
import { FacturacionTab } from "./facturacion-tab";
import { DigitalTab } from "./digital-tab";
import { sectionValid } from "./fields";
import { HistoryTab } from "./history-tab";
import { LaserTab } from "./laser-tab";
import { TiendaTab } from "./tienda-tab";

const ERRORS: Record<
  Exclude<SaveSettingsResult, { ok: true }>["error"],
  string
> = {
  forbidden: "Solo el dueño puede cambiar los ajustes.",
  stale:
    "Alguien guardó cambios mientras editabas. Recarga para ver la versión actual.",
  invalid: "Revisa los campos marcados.",
  unrestorable:
    "Esa versión ya no cumple las reglas actuales y no se puede restaurar.",
  server: "No pudimos guardar. Intenta de nuevo.",
};

// Inactive tabs in muted-foreground: the vendored 60 % foreground is
// 4.4:1 on the gray tab list (AA wants 4.5:1).
const TRIGGER =
  "text-muted-foreground data-active:text-foreground px-2 data-active:shadow-sm sm:px-3";

/** A red dot on a tab whose fields have errors, so a disabled save is explained. */
function ErrorDot({
  errors,
  section,
}: {
  errors: Record<string, string>;
  section: "digital" | "laser" | "tienda" | "avisos" | "envio" | "facturacion";
}) {
  if (sectionValid(errors, section)) return null;
  return (
    <>
      <span
        aria-hidden
        className="bg-destructive size-1.5 shrink-0 rounded-full"
        data-testid={`settings-tab-error-${section}`}
      />
      <span className="sr-only">(revisar)</span>
    </>
  );
}

export function SettingsForm({
  settings,
  version,
  history,
  historyLimit,
  canEdit,
  mxnPerUsd,
  serverNotifyEmails,
}: {
  settings: Settings;
  version: number | null;
  /** Newest first; may hold one extra row beyond `historyLimit` (only the predecessor for the last shown row). */
  history: SettingsVersion[];
  historyLimit: number;
  canEdit: boolean;
  mxnPerUsd: number;
  /** ORDER_NOTIFY_EMAIL: used while the Avisos list is empty. */
  serverNotifyEmails: string[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(settings);
  const [loadedVersion, setLoadedVersion] = useState(version);
  // Bumped on discard and on a new version: remounts the tabs so every
  // field's text matches the draft again, even one left blank.
  const [resets, setResets] = useState(0);
  const [status, setStatus] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  // A new version arrived (after a save or restore): start over from it, but
  // keep the status message, which a remount would lose.
  if (version !== loadedVersion) {
    setLoadedVersion(version);
    setDraft(settings);
    setResets((n) => n + 1);
  }
  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings],
  );
  const check = validateSettings(draft);
  const errors = check.ok ? {} : check.errors;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // In-page link clicks (client-side navigation) don't fire beforeunload.
    const guardLinks = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.target && a.target !== "_self") return;
      if (a.origin !== window.location.origin || a.hasAttribute("download")) {
        return;
      }
      if (!window.confirm("Tienes cambios sin guardar. ¿Salir sin guardar?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guardLinks, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guardLinks, true);
    };
  }, [dirty]);

  const run = (action: () => Promise<SaveSettingsResult>, okText: string) => {
    setStatus(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setStatus({ kind: "ok", text: okText });
          router.refresh();
        } else {
          setStatus({ kind: "error", text: ERRORS[result.error] });
        }
      } catch {
        // Network failure or an expired session.
        setStatus({ kind: "error", text: ERRORS.server });
      }
    });
  };

  const disabled = !canEdit || pending;
  const tab = { saved: settings, draft, setDraft, errors, disabled, mxnPerUsd };
  return (
    <div className="space-y-4 pb-28">
      {!canEdit ? (
        <p className="bg-muted/50 rounded-xl border px-4 py-3 text-sm">
          Solo el dueño puede cambiar los ajustes. Tú puedes verlos.
        </p>
      ) : null}
      {status ? (
        <p
          role="status"
          data-testid="settings-status"
          className={cn(
            "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm",
            status.kind === "ok"
              ? "border-success/30 bg-success-soft text-success"
              : "border-destructive/30 bg-destructive/5 text-destructive",
          )}
        >
          {status.kind === "ok" ? (
            <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
          )}
          {status.text}
        </p>
      ) : null}
      <Tabs defaultValue="digital">
        {/* Scrolls sideways on narrow phones instead of widening the page. */}
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="h-10 w-full sm:w-max">
            <TabsTrigger
              value="digital"
              data-testid="settings-tab-digital"
              className={TRIGGER}
            >
              <span className="sm:hidden">Digital</span>
              <span className="hidden sm:inline">{staffLabel("digital")}</span>
              <ErrorDot errors={errors} section="digital" />
            </TabsTrigger>
            <TabsTrigger
              value="laser"
              data-testid="settings-tab-laser"
              className={TRIGGER}
            >
              <span className="sm:hidden">Láser</span>
              <span className="hidden sm:inline">{staffLabel("laser")}</span>
              <ErrorDot errors={errors} section="laser" />
            </TabsTrigger>
            <TabsTrigger
              value="tienda"
              data-testid="settings-tab-tienda"
              className={TRIGGER}
            >
              Tienda
              <ErrorDot errors={errors} section="tienda" />
            </TabsTrigger>
            <TabsTrigger
              value="envio"
              data-testid="settings-tab-envio"
              className={TRIGGER}
            >
              Envío
              <ErrorDot errors={errors} section="envio" />
            </TabsTrigger>
            <TabsTrigger
              value="avisos"
              data-testid="settings-tab-avisos"
              className={TRIGGER}
            >
              Avisos
              <ErrorDot errors={errors} section="avisos" />
            </TabsTrigger>
            <TabsTrigger
              value="facturacion"
              data-testid="settings-tab-facturacion"
              className={TRIGGER}
            >
              Facturación
              <ErrorDot errors={errors} section="facturacion" />
            </TabsTrigger>
            <TabsTrigger
              value="historial"
              data-testid="settings-tab-historial"
              className={TRIGGER}
            >
              Historial
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="digital" className="pt-4">
          <DigitalTab key={resets} {...tab} />
        </TabsContent>
        <TabsContent value="laser" className="pt-4">
          <LaserTab key={resets} {...tab} />
        </TabsContent>
        <TabsContent value="tienda" className="pt-4">
          <TiendaTab key={resets} {...tab} />
        </TabsContent>
        <TabsContent value="envio" className="pt-4">
          <EnvioTab key={resets} {...tab} />
        </TabsContent>
        <TabsContent value="avisos" className="pt-4">
          <AvisosTab
            key={resets}
            {...tab}
            serverNotifyEmails={serverNotifyEmails}
          />
        </TabsContent>
        <TabsContent value="facturacion" className="pt-4">
          <FacturacionTab key={resets} {...tab} />
        </TabsContent>
        <TabsContent value="historial" className="pt-4">
          <HistoryTab
            history={history}
            limit={historyLimit}
            current={version}
            canEdit={canEdit && !pending}
            onRestore={(id) =>
              run(
                () => restoreSettings(id, version),
                `Versión ${id} restaurada.`,
              )
            }
          />
        </TabsContent>
      </Tabs>
      {canEdit && dirty ? (
        <div className="bg-background/90 fixed inset-x-0 bottom-0 z-40 border-t shadow-[0_-4px_16px_-8px_rgb(0_0_0/0.15)] backdrop-blur">
          {/* Lined up with the admin's content column (after the xl menu). */}
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8 xl:pl-64">
            <p
              className={cn(
                "flex items-center gap-2 text-sm font-medium",
                !check.ok && "text-destructive",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  check.ok ? "bg-warning" : "bg-destructive",
                )}
              />
              {check.ok ? "Cambios sin guardar" : "Revisa los campos marcados"}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                data-testid="settings-discard"
                disabled={pending}
                onClick={() => {
                  setDraft(settings);
                  setResets((n) => n + 1);
                  setStatus(null);
                }}
              >
                Descartar
              </Button>
              <Button
                data-testid="settings-save"
                disabled={pending || !check.ok}
                onClick={() =>
                  run(
                    () => saveSettings(draft, version),
                    "Cambios guardados. Los precios nuevos ya usan estos valores.",
                  )
                }
              >
                {pending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
