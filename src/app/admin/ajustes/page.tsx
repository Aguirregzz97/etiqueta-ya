import type { Metadata } from "next";
import Link from "next/link";
import { SettingsForm } from "@/components/admin/settings/settings-form";
import { getStaff, isOwner } from "@/lib/admin/staff";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { parseEmailList } from "@/lib/orders/email-list";
import {
  getSettingsStrict,
  listSettingsVersions,
  type CurrentSettings,
  type SettingsVersion,
} from "@/lib/settings/server";

export const metadata: Metadata = { title: "Ajustes · Panel · EtiquetaYa" };

const HISTORY_LIMIT = 50;

export default async function AjustesPage() {
  const [staff, fx, stored] = await Promise.all([
    getStaff(), // the admin layout already 404s non-staff
    getUsdMxnRate(),
    // Both reads or neither: a half-read page could show defaults as current
    // next to real history, and a save from it would fail as "stale".
    Promise.all([getSettingsStrict(), listSettingsVersions(HISTORY_LIMIT + 1)])
      .then(([current, history]) => ({ current, history }))
      .catch((error: unknown) => {
        console.error("settings: admin page could not read settings:", error);
        return null;
      }),
  ]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Ajustes</h1>
          <p className="text-muted-foreground max-w-2xl text-sm text-pretty">
            Utilidad, comisión, acomodo de etiquetas y avisos de pedidos. Los
            cambios aplican a los precios nuevos; los pedidos pagados no
            cambian.
          </p>
        </div>
        <Link
          href="/admin/pedidos"
          className="text-sm font-medium underline-offset-4 hover:underline"
        >
          Ver pedidos
        </Link>
      </div>
      {stored ? (
        <SettingsFormFor
          stored={stored}
          canEdit={isOwner(staff)}
          mxnPerUsd={fx.mxnPerUsd}
        />
      ) : (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/5 space-y-1 rounded-2xl border p-5 text-sm"
        >
          <p className="font-medium">No pudimos leer los ajustes.</p>
          <p className="text-muted-foreground">
            Recarga la página en un momento. Si sigue pasando, puede que la
            versión en uso ya no cumpla las reglas actuales: los precios usan
            los valores iniciales mientras tanto.
          </p>
        </div>
      )}
    </div>
  );
}

function SettingsFormFor({
  stored,
  canEdit,
  mxnPerUsd,
}: {
  stored: { current: CurrentSettings; history: SettingsVersion[] };
  canEdit: boolean;
  mxnPerUsd: number;
}) {
  return (
    <SettingsForm
      settings={stored.current.settings}
      version={stored.current.version}
      history={stored.history}
      historyLimit={HISTORY_LIMIT}
      canEdit={canEdit}
      mxnPerUsd={mxnPerUsd}
      serverNotifyEmails={parseEmailList(process.env.ORDER_NOTIFY_EMAIL)}
    />
  );
}
