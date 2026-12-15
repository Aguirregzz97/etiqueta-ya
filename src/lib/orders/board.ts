// The admin orders board: which stages it shows, when a card counts as
// getting old, and how rows become columns. Pure: shared by the server query,
// the board component and tests.
import type { Stage } from "./stages";

/** The board's columns, left to right: orders that still need work. */
export const BOARD_STAGES = [
  "new",
  "in_production",
  "ready",
] as const satisfies readonly Stage[];
export type BoardStage = (typeof BOARD_STAGES)[number];

/** Column titles: the ready column holds both pickups and shipments. */
export const BOARD_COLUMN_LABEL: Record<BoardStage, string> = {
  new: "Nuevo",
  in_production: "En producción",
  ready: "Listo / Enviado",
};

export function isBoardStage(stage: Stage): stage is BoardStage {
  return (BOARD_STAGES as readonly Stage[]).includes(stage);
}

export type AgeTone = "ok" | "warn" | "late";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Time in the stage (calendar time) at which a card turns amber, then red. */
export const AGE_THRESHOLDS: Record<
  BoardStage,
  { warn: number; late: number }
> = {
  new: { warn: 1 * DAY_MS, late: 2 * DAY_MS },
  in_production: { warn: 2 * DAY_MS, late: 4 * DAY_MS },
  // Pickup depends on the customer, so it may wait longer.
  ready: { warn: 3 * DAY_MS, late: 7 * DAY_MS },
};

export function ageTone(stage: BoardStage, since: Date, now: Date): AgeTone {
  const age = now.getTime() - since.getTime();
  const { warn, late } = AGE_THRESHOLDS[stage];
  if (age >= late) return "late";
  if (age >= warn) return "warn";
  return "ok";
}

const rtf = new Intl.RelativeTimeFormat("es-MX", { numeric: "always" });

/**
 * The card's age in whole elapsed units ("hace 1 día" from 24 h to 47 h), so
 * the text never runs ahead of the color, which uses the same elapsed time.
 */
export function stageAge(since: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - since.getTime()) / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return rtf.format(-minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.floor(hours / 24), "day");
}

/**
 * A column shows at most this many cards (the oldest); the rest are found by
 * searching. Far above this shop's volume, so it only guards the page.
 */
export const COLUMN_LIMIT = 100;

export interface BoardColumn<T> {
  stage: BoardStage;
  /** Oldest in the stage first, at most the limit. */
  cards: T[];
  /** Every order in the stage, shown or not. */
  total: number;
}

/**
 * Rows into columns, oldest first. `totals` are the real counts per stage
 * (the rows may be capped); a column never claims fewer than it shows.
 */
export function groupForBoard<T extends { stage: Stage; stageSince: Date }>(
  rows: T[],
  totals: Partial<Record<BoardStage, number>> = {},
  limit: number = COLUMN_LIMIT,
): BoardColumn<T>[] {
  return BOARD_STAGES.map((stage) => {
    const all = rows
      .filter((row) => row.stage === stage)
      .sort((a, b) => a.stageSince.getTime() - b.stageSince.getTime());
    const cards = all.slice(0, limit);
    return {
      stage,
      cards,
      total: Math.max(totals[stage] ?? all.length, all.length),
    };
  });
}

/**
 * What dropping a card from one column onto another does: "advance" to the
 * next column (like its button), "back" to the previous one (like "Regresar"
 * on the order page), and nothing for any other column, so a drop never
 * skips a stage (that would email the customer twice at once). A shipping
 * order (`shipping`) reaches "Enviado" from Estafeta's scans, never a drop.
 */
export function dropAction(
  from: BoardStage,
  to: BoardStage,
  shipping = false,
): "advance" | "back" | null {
  const i = BOARD_STAGES.indexOf(from);
  const j = BOARD_STAGES.indexOf(to);
  if (j === i + 1) return shipping && to === "ready" ? null : "advance";
  if (j === i - 1) return "back";
  return null;
}
