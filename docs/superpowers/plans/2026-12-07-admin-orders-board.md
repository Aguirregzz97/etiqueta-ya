# Admin Orders Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/admin/pedidos` open on a three-column board (Nuevos → En producción → Listo para recoger) where every open order is a card with an age badge and a one-click next-step button with undo.

**Architecture:** A pure module (`src/lib/orders/board.ts`) holds the board stages, age thresholds and grouping. A server query (`listBoardOrders`) returns open orders with the time they entered their stage. A server component renders columns and cards; a small client provider owns the undo toast (shared with the order page's status card through a new `stage-toast.tsx`) so the toast survives a card moving between columns.

**Tech Stack:** Next.js 16 App Router (RSC + server actions), React 19, Drizzle on Neon Postgres, Tailwind 4, shadcn `base-nova` on `@base-ui/react`, vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-07-admin-orders-board-design.md`

## Global Constraints

- Customer- and staff-facing copy is Spanish (Mexico); code, identifiers and comments are English.
- **Do not commit.** This repo's workflow (`.claude/skills/shipping-changes/SKILL.md`) leaves the change as an uncommitted working-tree diff until the user has reviewed it, `/code-review` has run, and the user has approved committing. Each task ends with checks, not a commit.
- No schema change, no migration, no new settings.
- Use only vendored UI from `src/components/ui/` (`button`, `badge`, `input` exist). `@base-ui/react` uses `render`, not `asChild`.
- Age thresholds (calendar time): Nuevos amber 1 day / red 2 days; En producción amber 2 / red 4; Listo para recoger amber 3 / red 7.
- Column cap: 100 cards; past that, show the oldest 100 and a link to `?etapa=<stage>`.
- Toast wording must stay exactly what `OrderStatusPanel` shows today.
- Before done: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e e2e/admin.spec.ts`.

## File Structure

| File | Status | Responsibility |
| --- | --- | --- |
| `src/lib/orders/board.ts` | create | `BOARD_STAGES`, `AGE_THRESHOLDS`, `ageTone`, `groupForBoard` (pure) |
| `src/lib/orders/board.test.ts` | create | unit tests for the above |
| `src/lib/orders/admin.ts` | modify | extract shared SQL columns; add `listBoardOrders` |
| `src/components/admin/stage-toast.tsx` | create | `useStageToast`, `StageToast`, `advancedToast` (client) |
| `src/components/admin/order-status-panel.tsx` | modify | use the shared toast; behavior unchanged |
| `src/components/admin/board-actions.tsx` | create | `BoardActions` provider + `AdvanceButton` (client) |
| `src/components/admin/order-board.tsx` | create | `OrderBoard`: columns and cards (server) |
| `src/app/admin/pedidos/page.tsx` | modify | board by default; list for `etapa`/`q`, with "← Tablero" |
| `src/app/admin/pedidos/[id]/page.tsx` | modify | "← Pedidos" goes to the board for open orders |
| `e2e/admin.spec.ts` | modify | board e2e test |
| `CLAUDE.md` | modify | mention the board in the admin panel paragraph |

---

### Task 1: Board rules (pure)

**Files:**
- Create: `src/lib/orders/board.ts`
- Test: `src/lib/orders/board.test.ts`

**Interfaces:**
- Consumes: `Stage` from `src/lib/orders/stages.ts`.
- Produces:
  - `BOARD_STAGES: readonly ["new", "in_production", "ready"]`
  - `type BoardStage = "new" | "in_production" | "ready"`
  - `isBoardStage(stage: Stage): stage is BoardStage`
  - `type AgeTone = "ok" | "warn" | "late"`
  - `ageTone(stage: BoardStage, since: Date, now: Date): AgeTone`
  - `COLUMN_LIMIT = 100`
  - `interface BoardColumn<T> { stage: BoardStage; cards: T[]; total: number }`
  - `groupForBoard<T extends { stage: Stage; stageSince: Date }>(rows: T[], limit?: number): BoardColumn<T>[]`

- [ ] **Step 1: Write the failing tests** — `src/lib/orders/board.test.ts`

```ts
import { describe, expect, it } from "vitest";
import {
  AGE_THRESHOLDS,
  BOARD_STAGES,
  ageTone,
  groupForBoard,
  isBoardStage,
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
  ] as const)("%s turns amber at %i days and red at %i", (stage, warn, late) => {
    expect(ageTone(stage, ago(warn * DAY - 1), now)).toBe("ok");
    expect(ageTone(stage, ago(warn * DAY), now)).toBe("warn");
    expect(ageTone(stage, ago(late * DAY - 1), now)).toBe("warn");
    expect(ageTone(stage, ago(late * DAY), now)).toBe("late");
  });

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
    const [first] = groupForBoard(rows, 2);
    expect(first.cards.map((r) => r.id)).toEqual(["a", "b"]);
    expect(first.total).toBe(3);
  });

  it("returns empty columns when there is nothing open", () => {
    expect(groupForBoard([]).map((c) => c.cards.length)).toEqual([0, 0, 0]);
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `pnpm test src/lib/orders/board.test.ts`
Expected: FAIL, cannot resolve `./board`.

- [ ] **Step 3: Implement** — `src/lib/orders/board.ts`

```ts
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

export function isBoardStage(stage: Stage): stage is BoardStage {
  return (BOARD_STAGES as readonly Stage[]).includes(stage);
}

export type AgeTone = "ok" | "warn" | "late";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Time in the stage (calendar time) at which a card turns amber, then red. */
export const AGE_THRESHOLDS: Record<BoardStage, { warn: number; late: number }> =
  {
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

/** More cards than this in one column link to that stage's list instead. */
export const COLUMN_LIMIT = 100;

export interface BoardColumn<T> {
  stage: BoardStage;
  /** Oldest in the stage first, at most the limit. */
  cards: T[];
  /** Every order in the stage, shown or not. */
  total: number;
}

export function groupForBoard<T extends { stage: Stage; stageSince: Date }>(
  rows: T[],
  limit: number = COLUMN_LIMIT,
): BoardColumn<T>[] {
  return BOARD_STAGES.map((stage) => {
    const all = rows
      .filter((row) => row.stage === stage)
      .sort((a, b) => a.stageSince.getTime() - b.stageSince.getTime());
    return { stage, cards: all.slice(0, limit), total: all.length };
  });
}
```

- [ ] **Step 4: Run to see it pass**

Run: `pnpm test src/lib/orders/board.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Check** — `npx tsc --noEmit` (no errors). Leave uncommitted.

---

### Task 2: Board query

**Files:**
- Modify: `src/lib/orders/admin.ts` (the `AdminOrderRow` interface and `listAdminOrders` at the top of the file)

**Interfaces:**
- Consumes: `BOARD_STAGES` from Task 1.
- Produces:
  - `interface AdminBoardRow extends AdminOrderRow { stageSince: Date }`
  - `listBoardOrders(): Promise<AdminBoardRow[]>` — paid orders in `BOARD_STAGES`, sorted by `stageSince` ascending.

DB queries aren't unit-tested in this repo (`*.db.test.ts` run locally only); this task is covered by the e2e test in Task 6 and the type-check.

- [ ] **Step 1: Extract the shared columns.** In `src/lib/orders/admin.ts`, add above `stageCounts` (and add `inArray` to the `drizzle-orm` import):

```ts
// Shared by the list and the board. The outer order is qualified by hand: in
// a single-table select Drizzle renders `${order.id}` unqualified, which
// would bind to the subquery.
const lineCountColumn = sql<number>`(select count(*)::int from ${orderLine} l where l.order_id = "order"."id")`;
const emailProblemColumn = sql<boolean>`(${order.notifiedAt} is null
  or exists (
    select 1 from ${orderEvent} e
    where e.order_id = "order"."id" and e.kind = 'paid'
      and e.email_sent_at is null)
  or exists (
    select 1 from ${orderEvent} e
    where e.order_id = "order"."id" and e.kind = 'advance'
      and e.email_sent_at is null
      and not exists (
        select 1 from ${orderEvent} n
        where n.order_id = e.order_id
          and (n.created_at, n.id) > (e.created_at, e.id))))`;
```

In `listAdminOrders`, replace the inline `lineCount: sql<number>...` and `emailProblem: sql<boolean>...` entries (and the comment above `lineCount`) with:

```ts
      lineCount: lineCountColumn,
      emailProblem: emailProblemColumn,
```

- [ ] **Step 2: Add the board query** below `listAdminOrders`:

```ts
export interface AdminBoardRow extends AdminOrderRow {
  /** When the order entered its current stage. */
  stageSince: Date;
}

/** Every paid order the board shows, oldest in its stage first. */
export async function listBoardOrders(): Promise<AdminBoardRow[]> {
  // The latest stage event is when it entered its stage; the payment (the
  // "paid" event, or paid_at for orders without events) for new ones.
  const stageSince = sql<Date>`coalesce(
    (select max(e.created_at) from ${orderEvent} e where e.order_id = "order"."id"),
    ${order.paidAt},
    ${order.createdAt})`.mapWith(order.createdAt);
  const rows = await getDb()
    .select({
      id: order.id,
      number: order.number,
      name: order.name,
      email: order.email,
      paidAt: order.paidAt,
      totalCentavos: order.totalCentavos,
      stage: order.stage,
      lineCount: lineCountColumn,
      emailProblem: emailProblemColumn,
      stageSince,
    })
    .from(order)
    .where(
      and(eq(order.status, "paid"), inArray(order.stage, [...BOARD_STAGES])),
    )
    .orderBy(stageSince)
    // Far above a working day's orders; the columns cap themselves at 100.
    .limit(1000);
  return rows.map((r) => ({ ...r, stage: isStage(r.stage) ? r.stage : "new" }));
}
```

Add `import { BOARD_STAGES } from "./board";` to the imports. `.mapWith(order.createdAt)` makes Drizzle decode the raw timestamp the same way as the column (a plain `new Date(string)` would read the timezone-less value as local time).

- [ ] **Step 3: Check** — `npx tsc --noEmit` and `pnpm lint` (no errors); `pnpm test` (all pass; `listAdminOrders` behavior unchanged). Leave uncommitted.

---

### Task 3: Shared stage toast

**Files:**
- Create: `src/components/admin/stage-toast.tsx`
- Modify: `src/components/admin/order-status-panel.tsx`

**Interfaces:**
- Consumes: `AdminActionResult`, `undoOrder` from `src/lib/orders/admin-actions.ts`; `STAGE_LABEL`, `Stage` from `src/lib/orders/stages.ts`.
- Produces (all from `stage-toast.tsx`, a `"use client"` module):
  - `interface StageToastState { tone: "ok" | "warn" | "error"; text: string; undo?: { orderId: string; from: Stage; doneText: string } }`
  - `advancedToast(orderId: string, next: Stage, emailFailed: boolean): StageToastState`
  - `useStageToast(): { toast: StageToastState | null; pending: boolean; run(action: () => Promise<AdminActionResult>, onOk: (emailFailed: boolean) => StageToastState): void; undo(): void; dismiss(): void }`
  - `StageToast(props: { toast: StageToastState | null; pending: boolean; onUndo(): void; onClose(): void }): JSX.Element | null`

The order page's status card must behave exactly as before (the existing `e2e/admin.spec.ts` test "staff move an order forward and back…" covers it).

- [ ] **Step 1: Create `src/components/admin/stage-toast.tsx`** (logic and markup moved verbatim from `OrderStatusPanel`):

```tsx
"use client";

import { CheckCircle2Icon, CircleAlertIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { undoOrder, type AdminActionResult } from "@/lib/orders/admin-actions";
import { STAGE_LABEL, type Stage } from "@/lib/orders/stages";
import { cn } from "@/lib/utils";

const ERRORS: Record<
  Exclude<AdminActionResult, { ok: true }>["reason"],
  string
> = {
  stale: "Este pedido cambió. Recarga para ver su estado.",
  email: "",
  invalid: "No se pudo hacer ese cambio.",
};

const TOAST_MS = 10_000;

export interface StageToastState {
  tone: "ok" | "warn" | "error";
  text: string;
  /** Undo the change that produced this toast (moves the order back from `from`). */
  undo?: { orderId: string; from: Stage; doneText: string };
}

/** What staff see after moving an order forward (the status card and the board). */
export function advancedToast(
  orderId: string,
  next: Stage,
  emailFailed: boolean,
): StageToastState {
  return {
    tone: emailFailed ? "warn" : "ok",
    text: emailFailed
      ? `Movido a ${STAGE_LABEL[next]}. El correo al cliente no se envió.`
      : `Movido a ${STAGE_LABEL[next]}. Le avisamos al cliente por correo.`,
    undo: {
      orderId,
      from: next,
      doneText: emailFailed
        ? "Cambio deshecho."
        : "Cambio deshecho. El cliente ya recibió el correo y no se le avisará del cambio.",
    },
  };
}

/**
 * Runs a stage action and keeps the toast that reports it: errors in words,
 * then a refresh so the page shows the real state either way.
 */
export function useStageToast() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<StageToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!toast) return;
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);

  function run(
    action: () => Promise<AdminActionResult>,
    onOk: (emailFailed: boolean) => StageToastState,
  ) {
    setToast(null);
    start(async () => {
      try {
        const result = await action();
        if (result.ok) setToast(onOk(false));
        else if (result.reason === "email") setToast(onOk(true));
        else setToast({ tone: "error", text: ERRORS[result.reason] });
      } catch {
        // Network or server failure (or an expired session): say so instead
        // of falling into the error page; the refresh shows the real state.
        setToast({ tone: "error", text: ERRORS.invalid });
      } finally {
        router.refresh();
      }
    });
  }

  function undo() {
    const target = toast?.undo;
    if (!target) return;
    run(
      () => undoOrder(target.orderId, target.from),
      () => ({ tone: "ok", text: target.doneText }),
    );
  }

  return { toast, pending, run, undo, dismiss: () => setToast(null) };
}

export function StageToast({
  toast,
  pending,
  onUndo,
  onClose,
}: {
  toast: StageToastState | null;
  pending: boolean;
  onUndo: () => void;
  onClose: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      className="bg-popover text-popover-foreground ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-2 fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl p-3 text-sm shadow-lg ring-1"
    >
      {toast.tone === "ok" ? (
        <CheckCircle2Icon aria-hidden className="size-5 shrink-0 text-emerald-600" />
      ) : (
        <CircleAlertIcon
          aria-hidden
          className={cn(
            "size-5 shrink-0",
            toast.tone === "error" ? "text-destructive" : "text-amber-600",
          )}
        />
      )}
      <span className="min-w-0 flex-1">{toast.text}</span>
      {toast.undo ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={onUndo}>
          Deshacer
        </Button>
      ) : null}
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="Cerrar aviso"
        onClick={onClose}
      >
        <XIcon />
      </Button>
    </div>
  );
}
```

- [ ] **Step 2: Use it in `OrderStatusPanel`.** In `src/components/admin/order-status-panel.tsx`:

1. Delete the `ERRORS` and `TOAST_MS` constants and the `Toast` interface.
2. Replace the `router`, `pending`/`start`, `toast`/`setToast`, `timer` declarations, the `useEffect`, and the `run` function with:

```tsx
  const { toast, pending, run, undo, dismiss } = useStageToast();
  const [refundOpen, setRefundOpen] = useState(false);
```

3. Replace the body of `advance()` with:

```tsx
  function advance() {
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed),
    );
  }
```

4. In `refund()`, replace the `undoFrom: "refunded", undoneText: "Se quitó el reembolso."` fields with:

```tsx
        undo: { orderId, from: "refunded", doneText: "Se quitó el reembolso." },
```

5. Replace the whole `{toast ? ( <div role=… ) : null}` block at the end with:

```tsx
      <StageToast
        toast={toast}
        pending={pending}
        onUndo={undo}
        onClose={dismiss}
      />
```

6. Fix imports: remove `CircleAlertIcon`, `XIcon`, `useRouter`, `useEffect`, `useRef`, `useTransition`, and `undoOrder` if no longer used (`goBack` still uses `undoOrder`, so keep it); add `import { StageToast, advancedToast, useStageToast } from "./stage-toast";`. Keep `CheckCircle2Icon` (used by "Pedido completado").

- [ ] **Step 3: Check** — `npx tsc --noEmit`, `pnpm lint` (no unused-import errors), `pnpm test`.
- [ ] **Step 4: Regression** — `pnpm test:e2e e2e/admin.spec.ts` (local only). Expected: all pass, including "staff move an order forward and back, and the customer sees it". Leave uncommitted.

---

### Task 4: Board components

**Files:**
- Create: `src/components/admin/board-actions.tsx`
- Create: `src/components/admin/order-board.tsx`

**Interfaces:**
- Consumes: Task 1 (`BoardColumn`, `ageTone`, `AgeTone`, `BoardStage`), Task 2 (`AdminBoardRow`), Task 3 (`useStageToast`, `StageToast`, `advancedToast`), `advanceOrder` from `admin-actions.ts`, `nextStage`/`STAGE_LABEL` from `stages.ts`, `timeAgo` from `format.ts`, `formatCentavos` from `email.ts`, `orderLabel` from `types.ts`.
- Produces:
  - `BoardActions({ children }: { children: React.ReactNode })` (client provider)
  - `AdvanceButton({ orderId, stage }: { orderId: string; stage: BoardStage })` (client)
  - `OrderBoard({ columns, now }: { columns: BoardColumn<AdminBoardRow>[]; now: Date })` (server)
  - Test ids for e2e: `board-column-<stage>` on each column, `board-card-<number>` on each card.

- [ ] **Step 1: Create `src/components/admin/board-actions.tsx`**

```tsx
"use client";

import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { createContext, useContext } from "react";
import { Button } from "@/components/ui/button";
import { advanceOrder } from "@/lib/orders/admin-actions";
import type { BoardStage } from "@/lib/orders/board";
import { nextStage } from "@/lib/orders/stages";
import { StageToast, advancedToast, useStageToast } from "./stage-toast";

const NEXT_ACTION: Record<BoardStage, string> = {
  new: "Pasar a producción",
  in_production: "Marcar como listo",
  ready: "Marcar como entregado",
};

interface BoardActionsValue {
  pending: boolean;
  advance(orderId: string, stage: BoardStage): void;
}

const Ctx = createContext<BoardActionsValue | null>(null);

/**
 * Owns the board's undo toast. It lives above the cards because a moved card
 * remounts in its new column, which would drop a toast kept inside it.
 */
export function BoardActions({ children }: { children: React.ReactNode }) {
  const { toast, pending, run, undo, dismiss } = useStageToast();
  function advance(orderId: string, stage: BoardStage) {
    const next = nextStage(stage);
    if (!next) return;
    run(
      () => advanceOrder(orderId, stage),
      (emailFailed) => advancedToast(orderId, next, emailFailed),
    );
  }
  return (
    <Ctx.Provider value={{ pending, advance }}>
      {children}
      <StageToast
        toast={toast}
        pending={pending}
        onUndo={undo}
        onClose={dismiss}
      />
    </Ctx.Provider>
  );
}

/** The card's next-step button; sits above the card's stretched link. */
export function AdvanceButton({
  orderId,
  stage,
}: {
  orderId: string;
  stage: BoardStage;
}) {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("AdvanceButton needs a BoardActions parent");
  return (
    <Button
      size="sm"
      className="relative z-10 mt-3 w-full"
      disabled={ctx.pending}
      onClick={() => ctx.advance(orderId, stage)}
    >
      {NEXT_ACTION[stage]}
      {stage === "ready" ? (
        <CheckIcon data-icon="inline-end" />
      ) : (
        <ArrowRightIcon data-icon="inline-end" />
      )}
    </Button>
  );
}
```

- [ ] **Step 2: Create `src/components/admin/order-board.tsx`**

```tsx
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { AdminBoardRow } from "@/lib/orders/admin";
import { ageTone, type AgeTone, type BoardColumn } from "@/lib/orders/board";
import { formatCentavos } from "@/lib/orders/email";
import { timeAgo } from "@/lib/orders/format";
import { STAGE_LABEL } from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import { cn } from "@/lib/utils";
import { AdvanceButton, BoardActions } from "./board-actions";

const TONE_CLASS: Record<AgeTone, string> = {
  ok: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  warn: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  late: "bg-destructive/10 text-destructive",
};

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
      <div className="grid items-start gap-4 md:grid-cols-3">
        {columns.map((column) => (
          <section
            key={column.stage}
            aria-label={STAGE_LABEL[column.stage]}
            data-testid={`board-column-${column.stage}`}
            className="bg-muted/50 space-y-3 rounded-2xl p-3"
          >
            <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
              {STAGE_LABEL[column.stage]}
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
                    <li
                      key={row.id}
                      data-testid={`board-card-${row.number}`}
                      className="bg-card hover:border-foreground/20 relative rounded-xl border p-3 shadow-xs transition-colors"
                    >
                      <Link
                        href={`/admin/pedidos/${row.id}`}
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
                          title={`En ${STAGE_LABEL[column.stage]} ${timeAgo(row.stageSince, now)} (${TONE_LABEL[tone]})`}
                        >
                          {timeAgo(row.stageSince, now)}
                        </span>
                        {row.emailProblem ? (
                          <Badge variant="destructive">Correo no enviado</Badge>
                        ) : null}
                      </div>
                      <AdvanceButton orderId={row.id} stage={column.stage} />
                    </li>
                  );
                })}
              </ul>
            )}
            {column.total > column.cards.length ? (
              <Link
                href={`/admin/pedidos?etapa=${column.stage}`}
                className="text-muted-foreground block px-1 text-xs underline-offset-4 hover:underline"
              >
                Mostrando {column.cards.length} de {column.total} · ver todos
              </Link>
            ) : null}
          </section>
        ))}
      </div>
    </BoardActions>
  );
}
```

- [ ] **Step 3: Check** — `npx tsc --noEmit` and `pnpm lint`. Leave uncommitted (the board is wired up in Task 5).

---

### Task 5: Wire up the pages

**Files:**
- Modify: `src/app/admin/pedidos/page.tsx`
- Modify: `src/app/admin/pedidos/[id]/page.tsx` (the "← Pedidos" `Link`, around line 91)

**Interfaces:**
- Consumes: `listBoardOrders` (Task 2), `groupForBoard`, `isBoardStage` (Task 1), `OrderBoard` (Task 4), existing `stageCounts`, `listAdminOrders`.

- [ ] **Step 1: Board as the default view.** In `src/app/admin/pedidos/page.tsx`:

1. Add imports:

```tsx
import { ArrowLeftIcon } from "lucide-react";
import { OrderBoard } from "@/components/admin/order-board";
import { groupForBoard } from "@/lib/orders/board";
```

and add `listBoardOrders` to the `@/lib/orders/admin` import.

2. At the top of `AdminOrdersPage`, after `const params = await searchParams;`, add the board branch:

```tsx
  // No stage and no search: the board of orders that still need work.
  if (!params.etapa && !params.q?.trim()) {
    const [counts, rows] = await Promise.all([stageCounts(), listBoardOrders()]);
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
        <OrderBoard columns={groupForBoard(rows)} now={new Date()} />
        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
          <nav aria-label="Historial" className="flex flex-wrap gap-2">
            {(["delivered", "refunded"] as const).map((s) => (
              <Link
                key={s}
                href={`/admin/pedidos?etapa=${s}`}
                className="hover:bg-muted rounded-full border px-3 py-1 text-sm"
              >
                {TAB_LABEL[s]} <span className="tabular-nums">{counts[s]}</span>
              </Link>
            ))}
          </nav>
          <form action="/admin/pedidos" className="w-full max-w-md">
            <Input
              type="search"
              name="q"
              placeholder="Buscar por número, nombre, correo o teléfono"
              aria-label="Buscar pedidos"
            />
          </form>
        </div>
      </>
    );
  }
```

3. In the existing list view's return, add a link back to the board as the first child of the fragment (before the title row):

```tsx
      <Link
        href="/admin/pedidos"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        Tablero
      </Link>
```

The list view is otherwise unchanged. Its search `<form>` keeps the hidden `etapa` input, so searching from the list stays in the list.

- [ ] **Step 2: Back link from an order.** In `src/app/admin/pedidos/[id]/page.tsx`, add `import { isBoardStage } from "@/lib/orders/board";` and change the "← Pedidos" link's `href`:

```tsx
          href={
            isBoardStage(order.stage)
              ? "/admin/pedidos"
              : `/admin/pedidos?etapa=${order.stage}`
          }
```

- [ ] **Step 3: Check** — `npx tsc --noEmit`, `pnpm lint`, `pnpm build`.
- [ ] **Step 4: Look at it** — `pnpm dev`, sign in as staff, open `http://localhost:3000/admin/pedidos`: three columns, oldest on top, badges colored, the button moves a card and the toast offers Deshacer; "Entregados"/"Reembolsados" and search open the list with "← Tablero". Leave uncommitted.

---

### Task 6: E2E test and docs

**Files:**
- Modify: `e2e/admin.spec.ts` (inside `test.describe("with the staging database", …)`, after the "staff move an order forward and back…" test)
- Modify: `CLAUDE.md` (the **Admin panel** paragraph)

- [ ] **Step 1: Add the e2e test**

```ts
  test("the board moves an order to the next column, and undo brings it back", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);

    await page.goto("/admin/pedidos");
    const nuevos = page.getByTestId("board-column-new");
    const produccion = page.getByTestId("board-column-in_production");
    const card = (column: typeof nuevos) =>
      column.getByTestId(`board-card-${seeded.number}`);

    await expect(card(nuevos)).toBeVisible();
    await card(nuevos)
      .getByRole("button", { name: "Pasar a producción" })
      .click();
    await expect(card(produccion)).toBeVisible();
    await expect(card(nuevos)).toHaveCount(0);

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(card(nuevos)).toBeVisible();
    await expect(card(produccion)).toHaveCount(0);

    // The card opens the order.
    await card(nuevos).getByRole("link").click();
    await expect(
      page.getByRole("heading", { name: `EY-${seeded.number}` }),
    ).toBeVisible();
  });
```

- [ ] **Step 2: Run it** — `pnpm test:e2e e2e/admin.spec.ts` (local only; seeds and deletes its own staging rows). Expected: all tests pass, including the new one.

- [ ] **Step 3: Update `CLAUDE.md`.** In the **Admin panel** paragraph, replace `(`/admin/pedidos` list by stage with search, and` with:

```
(`/admin/pedidos` opens on a board of open orders — Nuevos, En producción,
  Listo para recoger, oldest first, with age badges from
  `src/lib/orders/board.ts` and a next-step button with undo — and lists
  delivered/refunded orders and search results by stage, and
```

and in the repo layout, change `src/app/admin/      # admin panel (/admin/pedidos)` to `src/app/admin/      # admin panel (/admin/pedidos board + lists, /admin/ajustes)`.

- [ ] **Step 4: Full check** — `pnpm test`, `pnpm lint`, `pnpm format` then `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`. All green. Leave uncommitted and hand over for review per `shipping-changes`.
