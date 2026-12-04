import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { requireStaff } from "@/lib/admin/staff";
import { listAdminOrders, stageCounts } from "@/lib/orders/admin";
import { formatCentavos } from "@/lib/orders/email";
import { timeAgo } from "@/lib/orders/format";
import { STAGE_LABEL, STAGES, isStage, type Stage } from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import { cn } from "@/lib/utils";

const TAB_LABEL: Record<Stage, string> = {
  new: "Nuevos",
  in_production: "En producción",
  ready: "Listos",
  delivered: "Entregados",
  refunded: "Reembolsados",
};
const PAGE = 50;
const MAX_ROWS = 500;

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ etapa?: string; q?: string; n?: string }>;
}) {
  await requireStaff();
  const params = await searchParams;
  const stage: Stage = isStage(params.etapa) ? params.etapa : "new";
  const q = params.q?.trim() || undefined;
  const limit = Math.min(Math.max(Number(params.n) || PAGE, PAGE), MAX_ROWS);
  const [counts, rows] = await Promise.all([
    stageCounts(),
    listAdminOrders({ stage, q, limit }),
  ]);
  const more = new URLSearchParams({ etapa: stage, n: String(limit + PAGE) });
  if (q) more.set("q", q);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Pedidos</h1>
        <Link
          href="/admin/ajustes"
          className="text-sm font-medium underline-offset-4 hover:underline"
        >
          Ajustes
        </Link>
      </div>
      <nav aria-label="Etapas" className="flex flex-wrap gap-2">
        {STAGES.map((s) => (
          <Link
            key={s}
            href={`/admin/pedidos?etapa=${s}`}
            aria-current={!q && s === stage ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              !q && s === stage
                ? "bg-foreground text-background"
                : "hover:bg-muted",
            )}
          >
            {TAB_LABEL[s]} <span className="tabular-nums">{counts[s]}</span>
          </Link>
        ))}
      </nav>
      <form action="/admin/pedidos" className="max-w-md">
        <input type="hidden" name="etapa" value={stage} />
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Buscar por número, nombre, correo o teléfono"
          aria-label="Buscar pedidos"
        />
      </form>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">No hay pedidos aquí.</p>
      ) : (
        <ul className="divide-y rounded-2xl border">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/admin/pedidos/${row.id}`}
                className="hover:bg-muted/50 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {orderLabel(row.number)} ·{" "}
                    {row.name ?? row.email ?? "Sin nombre"}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {row.paidAt ? (
                      <time
                        dateTime={row.paidAt.toISOString()}
                        title={dateFormat.format(row.paidAt)}
                      >
                        {timeAgo(row.paidAt)}
                      </time>
                    ) : null}
                    {" · "}
                    {row.lineCount}{" "}
                    {row.lineCount === 1 ? "producto" : "productos"}
                    {q ? ` · ${STAGE_LABEL[row.stage]}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {row.emailProblem ? (
                    <Badge variant="destructive">Correo no enviado</Badge>
                  ) : null}
                  <span className="font-semibold tabular-nums">
                    {formatCentavos(row.totalCentavos)}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length === limit && limit < MAX_ROWS ? (
        <Link href={`/admin/pedidos?${more}`} className="text-sm underline">
          Ver más
        </Link>
      ) : null}
    </>
  );
}
