import type { Metadata } from "next";
import { PickupPlanner } from "@/components/admin/pickups/pickup-planner";
import { requireStaff } from "@/lib/admin/staff";
import { getSettings } from "@/lib/settings/server";
import { mtyToday, nextBusinessDay, originMissing } from "@/lib/shipping/label";
import { listPickupLabels } from "@/lib/shipping/shipments";

export const metadata: Metadata = { title: "Recolecciones" };

export default async function RecoleccionesPage() {
  await requireStaff();
  const now = new Date();
  const [{ waiting, booked }, { settings }] = await Promise.all([
    listPickupLabels(mtyToday(now)),
    getSettings(),
  ]);
  const missing = originMissing(settings.envio);
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Recolecciones</h1>
        <p className="text-muted-foreground max-w-2xl text-sm text-pretty">
          Las guías ya generadas, para que la paquetería pase por todas las
          cajas en una sola visita a tu dirección de origen.
        </p>
      </header>
      <PickupPlanner
        waiting={waiting}
        booked={booked}
        defaultDate={nextBusinessDay(now)}
        originProblem={
          missing.length > 0
            ? `Completa la dirección de origen en Ajustes → Envío (${missing.join(", ")}).`
            : null
        }
      />
    </div>
  );
}
