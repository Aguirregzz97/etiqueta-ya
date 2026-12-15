import { describe, expect, it } from "vitest";
import {
  AGE_THRESHOLDS,
  BOARD_STAGES,
  ageTone,
  groupForBoard,
  dropAction,
  isBoardStage,
  stageAge,
} from "./board";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-07T18:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("ageTone", () => {
  it("is ok for a fresh order in any stage", () => {
    for (const stage of BOARD_STAGES) {
      expect(ageTone(stage, ago(60_000), now)).toBe("ok");
    }
  });

  it.each([
    ["new", 1, 2],
    ["in_production", 2, 4],
    ["ready", 3, 7],
  ] as const)(
    "%s turns amber at %i days and red at %i",
    (stage, warn, late) => {
      expect(ageTone(stage, ago(warn * DAY - 1), now)).toBe("ok");
      expect(ageTone(stage, ago(warn * DAY), now)).toBe("warn");
      expect(ageTone(stage, ago(late * DAY - 1), now)).toBe("warn");
      expect(ageTone(stage, ago(late * DAY), now)).toBe("late");
    },
  );

  it("keeps the thresholds in increasing order", () => {
    for (const stage of BOARD_STAGES) {
      const t = AGE_THRESHOLDS[stage];
      expect(t.warn).toBeLessThan(t.late);
    }
  });
});

describe("isBoardStage", () => {
  it("accepts the three open stages only", () => {
    expect(isBoardStage("new")).toBe(true);
    expect(isBoardStage("in_production")).toBe(true);
    expect(isBoardStage("ready")).toBe(true);
    expect(isBoardStage("delivered")).toBe(false);
    expect(isBoardStage("refunded")).toBe(false);
  });
});

describe("groupForBoard", () => {
  const row = (id: string, stage: string, hoursAgo: number) => ({
    id,
    stage: stage as never,
    stageSince: ago(hoursAgo * 60 * 60 * 1000),
  });

  it("puts each order in its column, oldest first, in board order", () => {
    const columns = groupForBoard([
      row("a", "new", 1),
      row("b", "ready", 5),
      row("c", "new", 30),
      row("d", "in_production", 2),
      row("e", "delivered", 99),
    ]);
    expect(columns.map((c) => c.stage)).toEqual([
      "new",
      "in_production",
      "ready",
    ]);
    expect(columns[0].cards.map((r) => r.id)).toEqual(["c", "a"]);
    expect(columns[1].cards.map((r) => r.id)).toEqual(["d"]);
    expect(columns[2].cards.map((r) => r.id)).toEqual(["b"]);
    expect(columns.map((c) => c.total)).toEqual([2, 1, 1]);
  });

  it("caps a column but keeps its total", () => {
    const rows = [row("a", "new", 3), row("b", "new", 2), row("c", "new", 1)];
    const [first] = groupForBoard(rows, {}, 2);
    expect(first.cards.map((r) => r.id)).toEqual(["a", "b"]);
    expect(first.total).toBe(3);
  });

  it("returns empty columns when there is nothing open", () => {
    expect(groupForBoard([]).map((c) => c.cards.length)).toEqual([0, 0, 0]);
  });
});

describe("groupForBoard totals", () => {
  it("uses the real counts when the rows were capped", () => {
    const rows = [{ id: "a", stage: "new" as const, stageSince: ago(DAY) }];
    const columns = groupForBoard(rows, { new: 140, in_production: 0 });
    expect(columns[0].total).toBe(140);
    // Never fewer than it shows, even with a stale count.
    expect(groupForBoard(rows, { new: 0 })[0].total).toBe(1);
  });
});

describe("stageAge", () => {
  const H = 60 * 60 * 1000;
  it("counts whole elapsed units", () => {
    expect(stageAge(ago(30_000), now)).toBe("ahora");
    expect(stageAge(ago(5 * 60_000), now)).toBe("hace 5 minutos");
    expect(stageAge(ago(90 * 60_000), now)).toBe("hace 1 hora");
    expect(stageAge(ago(23 * H + 59 * 60_000), now)).toBe("hace 23 horas");
    expect(stageAge(ago(36 * H), now)).toBe("hace 1 día");
    expect(stageAge(ago(48 * H), now)).toBe("hace 2 días");
  });

  it("never says 2 días while a new order is still amber", () => {
    const since = ago(AGE_THRESHOLDS.new.late - 1);
    expect(ageTone("new", since, now)).toBe("warn");
    expect(stageAge(since, now)).toBe("hace 1 día");
  });
});

describe("dropAction", () => {
  it("moves forward to the next column and back to the previous one", () => {
    expect(dropAction("new", "in_production")).toBe("advance");
    expect(dropAction("in_production", "ready")).toBe("advance");
    expect(dropAction("in_production", "new")).toBe("back");
    expect(dropAction("ready", "in_production")).toBe("back");
  });
  it("refuses skipping a column, or staying put", () => {
    expect(dropAction("new", "ready")).toBeNull();
    expect(dropAction("ready", "new")).toBeNull();
    expect(dropAction("new", "new")).toBeNull();
    // Estafeta's scans ship shipping orders; going back still works.
    expect(dropAction("in_production", "ready", true)).toBeNull();
    expect(dropAction("new", "in_production", true)).toBe("advance");
    expect(dropAction("ready", "in_production", true)).toBe("back");
  });
});
