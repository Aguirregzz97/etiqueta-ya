import type { Metadata } from "next";
import Link from "next/link";
import { SettingsForm } from "@/components/admin/settings/settings-form";
import { getStaff, isOwner } from "@/lib/admin/staff";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings, listSettingsVersions } from "@/lib/settings/server";

export const metadata: Metadata = { title: "Ajustes · Panel · EtiquetaYa" };

const HISTORY_LIMIT = 50;

export default async function AjustesPage() {
  const [staff, current, history, fx] = await Promise.all([
    getStaff(), // the admin layout already 404s non-staff
    getSettings(),
    listSettingsVersions(HISTORY_LIMIT + 1),
    getUsdMxnRate(),
  ]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Ajustes</h1>
          <p className="text-muted-foreground max-w-2xl text-sm text-pretty">
            Utilidad, comisión y acomodo de etiquetas. Los cambios aplican a los
            precios nuevos; los pedidos pagados no cambian.
          </p>
        </div>
        <Link
          href="/admin/pedidos"
          className="text-sm font-medium underline-offset-4 hover:underline"
        >
          Ver pedidos
        </Link>
      </div>
      <SettingsForm
        settings={current.settings}
        version={current.version}
        history={history}
        historyLimit={HISTORY_LIMIT}
        canEdit={isOwner(staff)}
        mxnPerUsd={fx.mxnPerUsd}
      />
    </div>
  );
}
