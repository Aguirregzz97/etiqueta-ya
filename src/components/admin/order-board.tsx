import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { AdminBoardRow } from "@/lib/orders/admin";
import {
  BOARD_COLUMN_LABEL,
  ageTone,
  stageAge,
  type AgeTone,
  type BoardColumn,
} from "@/lib/orders/board";
import { formatCentavos } from "@/lib/orders/email";
import { stageLabel } from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import { cn } from "@/lib/utils";
import {
  AdvanceButton,
  BoardActions,
  BoardColumnSwitch,
  DraggableCard,
  DropColumn,
} from "./board-actions";

const TONE_CLASS: Record<AgeTone, string> = {
  ok: "bg-success-soft text-success",
  warn: "bg-warning-soft text-warning",
  late: "bg-destructive/10 text-destructive",
};

/** The phone switch's names: short enough for a third of the screen. */
const BOARD_SHORT_LABEL = {
  new: "Nuevo",
  in_production: "Producción",
  ready: "Listo",
} as const;

const TONE_LABEL: Record<AgeTone, string> = {
  ok: "a tiempo",
  warn: "tardando",
  late: "atrasado",
};

/** Open orders as columns, oldest on top, each card with its next step. */
export function OrderBoard({
  columns,
  now,
}: {
  columns: BoardColumn<AdminBoardRow>[];
  now: Date;
}) {
  return (
    <BoardActions>
      <BoardColumnSwitch
        columns={columns.map((c) => ({
          stage: c.stage,
          label: BOARD_SHORT_LABEL[c.stage],
          total: c.total,
        }))}
      />
      <div className="grid items-start gap-4 max-md:mt-3 md:grid-cols-3">
        {columns.map((column) => (
          <DropColumn
            key={column.stage}
            stage={column.stage}
            label={BOARD_COLUMN_LABEL[column.stage]}
            testId={`board-column-${column.stage}`}
            className="bg-muted/50 space-y-3 rounded-2xl p-3"
          >
            <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
              {BOARD_COLUMN_LABEL[column.stage]}
              <span className="bg-background rounded-full px-2 py-0.5 text-xs tabular-nums">
                {column.total}
              </span>
            </h2>
            {column.cards.length === 0 ? (
              <p className="text-muted-foreground px-1 py-6 text-center text-sm">
                Nada pendiente
              </p>
            ) : (
              <ul className="space-y-2">
                {column.cards.map((row) => {
                  const tone = ageTone(column.stage, row.stageSince, now);
                  return (
                    <DraggableCard
                      key={row.id}
                      orderId={row.id}
                      stage={column.stage}
                      fulfillment={row.fulfillment}
                      testId={`board-card-${row.number}`}
                      // No opacity transition: Chrome loses the drag (no
                      // drag image, no dragend) on a card mid-transition.
                      className="bg-card hover:border-foreground/20 relative rounded-xl border p-3 shadow-xs transition-colors"
                    >
                      <Link
                        href={`/admin/pedidos/${row.id}`}
                        // The card drags, not the link's URL.
                        draggable={false}
                        className="font-medium after:absolute after:inset-0 after:rounded-xl"
                      >
                        {orderLabel(row.number)} ·{" "}
                        {row.name ?? row.email ?? "Sin nombre"}
                      </Link>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {row.lineCount}{" "}
                        {row.lineCount === 1 ? "producto" : "productos"} ·{" "}
                        <span className="tabular-nums">
                          {formatCentavos(row.totalCentavos)}
                        </span>
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium",
                            TONE_CLASS[tone],
                          )}
                          title={`En ${stageLabel(column.stage, row.fulfillment)} ${stageAge(row.stageSince, now)} (${TONE_LABEL[tone]})`}
                        >
                          {stageAge(row.stageSince, now)}
                        </span>
                        <Badge variant="outline">
                          {row.fulfillment === "shipping"
                            ? `Envío · CP ${row.shippingPostalCode ?? "—"}`
                            : "Recoger"}
                        </Badge>
                        {row.emailProblem ? (
                          <Badge variant="destructive">Correo no enviado</Badge>
                        ) : null}
                        {row.trackingWarning ? (
                          <Badge
                            variant="destructive"
                            title={row.trackingWarning}
                          >
                            Revisar envío
                          </Badge>
                        ) : null}
                      </div>
                      <AdvanceButton
                        orderId={row.id}
                        stage={column.stage}
                        fulfillment={row.fulfillment}
                        tracked={row.tracked}
                      />
                    </DraggableCard>
                  );
                })}
              </ul>
            )}
            {column.total > column.cards.length ? (
              <p className="text-muted-foreground px-1 text-xs">
                Mostrando los {column.cards.length} más antiguos de{" "}
                {column.total}. Busca un pedido para encontrar los demás.
              </p>
            ) : null}
          </DropColumn>
        ))}
      </div>
    </BoardActions>
  );
}
