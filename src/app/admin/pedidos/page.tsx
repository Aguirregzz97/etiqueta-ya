import { ChartColumnIcon, SearchIcon, SettingsIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { OrderBoard } from "@/components/admin/order-board";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isOwner, requireStaff } from "@/lib/admin/staff";
import {
  listAdminOrders,
  listBoardOrders,
  stageCounts,
  type AdminOrderRow,
} from "@/lib/orders/admin";
import { BOARD_STAGES, groupForBoard } from "@/lib/orders/board";
import { formatCentavos } from "@/lib/orders/email";
import { timeAgo } from "@/lib/orders/format";
import { stageLabel, type Stage } from "@/lib/orders/stages";
import type { Fulfillment } from "@/lib/shipping/delivery";
import { orderLabel } from "@/lib/orders/types";
import { cn } from "@/lib/utils";

/** The page's views: the board of open orders, and the two finished stages. */
type View = "active" | "delivered" | "refunded";

const VIEW_LABEL: Record<View, string> = {
  active: "En curso",
  delivered: "Entregados",
  refunded: "Reembolsados",
};

const VIEW_HREF: Record<View, string> = {
  active: "/admin/pedidos",
  delivered: "/admin/pedidos?etapa=delivered",
  refunded: "/admin/pedidos?etapa=refunded",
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
  const staff = await requireStaff();
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  // Any other `etapa` (old links to the open stages) is the board.
  const view: View =
    params.etapa === "delivered" || params.etapa === "refunded"
      ? params.etapa
      : "active";
  const limit = Math.min(Math.max(Number(params.n) || PAGE, PAGE), MAX_ROWS);
  const counts = await stageCounts();
  const viewCount: Record<View, number> = {
    active: BOARD_STAGES.reduce((sum, s) => sum + counts[s], 0),
    delivered: counts.delivered,
    refunded: counts.refunded,
  };

  let content: React.ReactNode;
  if (q) {
    const rows = await listAdminOrders({ q, limit });
    const more = new URLSearchParams({ q, n: String(limit + PAGE) });
    if (view !== "active") more.set("etapa", view);
    content = (
      <>
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span>
            {rows.length === 0
              ? `Ningún pedido coincide con “${q}”.`
              : `${rows.length === limit ? `${limit}+` : rows.length} ${
                  rows.length === 1 ? "resultado" : "resultados"
                } para “${q}”`}
          </span>
          <Link
            href={VIEW_HREF[view]}
            className="text-foreground inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
          >
            <XIcon className="size-3.5" aria-hidden />
            Limpiar
          </Link>
        </p>
        {rows.length > 0 ? <OrderList rows={rows} showStage /> : null}
        {rows.length === limit && limit < MAX_ROWS ? (
          <Link href={`/admin/pedidos?${more}`} className="text-sm underline">
            Ver más
          </Link>
        ) : null}
      </>
    );
  } else if (view === "active") {
    content = (
      <OrderBoard
        columns={groupForBoard(await listBoardOrders(), counts)}
        now={new Date()}
      />
    );
  } else {
    const rows = await listAdminOrders({ stage: view, limit });
    const more = new URLSearchParams({ etapa: view, n: String(limit + PAGE) });
    content = (
      <>
        <OrderList rows={rows} />
        {rows.length === limit && limit < MAX_ROWS ? (
          <Link href={`/admin/pedidos?${more}`} className="text-sm underline">
            Ver más
          </Link>
        ) : null}
      </>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">Pedidos</h1>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <form
              action="/admin/pedidos"
              role="search"
              className="relative flex-1 sm:w-80"
            >
              {/* "Limpiar" returns to the tab the search started from. */}
              {view !== "active" ? (
                <input type="hidden" name="etapa" value={view} />
              ) : null}
              <SearchIcon
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Buscar número, nombre, correo o teléfono"
                aria-label="Buscar pedidos"
                className="pl-8"
              />
            </form>
            {isOwner(staff) ? (
              <Link
                href="/admin/ventas"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                <ChartColumnIcon data-icon="inline-start" />
                Ventas
              </Link>
            ) : null}
            <Link
              href="/admin/ajustes"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <SettingsIcon data-icon="inline-start" />
              Ajustes
            </Link>
          </div>
        </div>
        <nav aria-label="Vistas" className="flex gap-6 border-b">
          {(Object.keys(VIEW_LABEL) as View[]).map((v) => {
            const current = !q && v === view;
            return (
              <Link
                key={v}
                href={VIEW_HREF[v]}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition-colors",
                  current
                    ? "border-foreground text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {VIEW_LABEL[v]}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    current ? "bg-foreground text-background" : "bg-muted",
                  )}
                >
                  {viewCount[v]}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
      {content}
    </>
  );
}

/** Finished orders and search results, newest first. */
function OrderList({
  rows,
  showStage = false,
}: {
  rows: AdminOrderRow[];
  /** Search results span every stage. */
  showStage?: boolean;
}) {
  if (rows.length === 0) {
    return <p className="text-muted-foreground">No hay pedidos aquí.</p>;
  }
  return (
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
                {row.lineCount} {row.lineCount === 1 ? "producto" : "productos"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {showStage ? (
                <StageBadge stage={row.stage} fulfillment={row.fulfillment} />
              ) : null}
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
  );
}

function StageBadge({
  stage,
  fulfillment,
}: {
  stage: Stage;
  fulfillment: Fulfillment;
}) {
  return (
    <Badge variant={stage === "refunded" ? "destructive" : "secondary"}>
      {stageLabel(stage, fulfillment)}
    </Badge>
  );
}
