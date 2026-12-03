# Admin Panel for Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff see paid orders at `/admin/pedidos`, move them through
`new → in_production → ready → delivered` (or mark them refunded), each step
emails the customer, and the customer's `/pedido/[id]` shows the step. Also:
deleting a user with ordered designs works.

**Architecture:** A pure stage machine (`stages.ts`) decides legal moves; one
SQL statement (a CTE) moves the stage *and* writes the `order_event` row, so a
stale click changes nothing. Emails are sent after the move commits and their
outcome is stored on the event. Admin pages are server components guarded by
`requireStaff()`; small client components call server actions.

**Tech Stack:** Next.js 16 App Router (server components + server actions),
Drizzle 0.45 on Neon HTTP (`getDb()`, `db.execute`, `db.batch`), Resend 6.39,
Vitest 5, Playwright 1.65, Better Auth 1.7.25, Tailwind + shadcn (base-ui).

**Spec:** `docs/superpowers/specs/2026-12-03-admin-orders-design.md`

## Global Constraints

- Never print, `cat`, or echo `.env.local` or any secret value. Check that a
  variable exists with `grep -c '^NAME=' .env.local` only.
- Stage explicit file paths only (`git add <paths>`); never `git add -A` or
  `git add .`.
- Migrations must stay backward-compatible with the code already live (only
  add tables/columns, relax constraints).
- `pnpm db:migrate` migrates the **staging** Neon branch (from `.env.local`);
  that is expected. Never point anything at production.
- Stage values: `new` | `in_production` | `ready` | `delivered` | `refunded`.
  Labels: Nuevo, En producción, Listo para recoger, Entregado, Reembolsado.
- Event kinds: `paid` | `advance` | `undo` | `refund`. Only `paid` and
  `advance` have an email.
- Customer email subjects (exact): `Recibimos tu pedido EY-1042`,
  `Tu pedido EY-1042 está en producción`, `Tu pedido EY-1042 está listo`,
  `Tu pedido EY-1042 fue entregado`.
- Stale message (exact): `Este pedido cambió. Recarga para ver su estado.`
- Email error texts (exact): `Correo no configurado` (no `RESEND_API_KEY`),
  `Sin correo del cliente` (order has no email). Stored errors are at most
  200 characters and never contain keys or email bodies.
- Inline styles in email HTML use single quotes inside `style=""`
  (`'Segoe UI'`), hex colors only.
- Non-staff get the not-found page from every `/admin` page and action.
- No browser dialogs (`alert`/`confirm`); confirmations are inline.
- Before a task is done: `pnpm test`, `pnpm lint`, `pnpm format:check`,
  `npx tsc --noEmit` pass (and `pnpm build` in tasks that touch pages).
- Do not start, stop or restart the dev server on :3000 (the user runs it).
  Playwright reuses it.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/orders/stages.ts` (+test) | Pure: stages, labels, kinds, `nextStage`, `undoTarget`, `canRefund`, `sendsEmail` |
| `src/lib/orders/format.ts` (+test) | Pure: `whatsAppLink`, `timeAgo` |
| `src/lib/db/order-schema.ts` | `order.stage`, `orderEvent` table |
| `src/lib/db/design-file-schema.ts` | owner FK `set null`, relaxed check |
| `drizzle/0005_*.sql` | generated migration |
| `src/lib/orders/types.ts` | `OrderRecord.stage` |
| `src/lib/orders/email-parts.ts` | shared email palette, font, escape, button |
| `src/lib/orders/customer-email.ts` (+test) | Pure: customer email per stage |
| `src/lib/orders/mail.ts` | server-only: `sendEmail` through Resend |
| `src/lib/orders/events.ts` | server-only: event queries and the guarded `moveStage` |
| `src/lib/orders/notify.ts` | shop email (refactored), `sendStageEmail`, `sendPaidConfirmation` |
| `src/lib/orders/on-paid.ts` (+test) | Pure orchestration of the webhook's paid side effects |
| `src/lib/orders/admin.ts` | server-only: admin list/count/detail queries |
| `src/lib/orders/admin-actions.ts` | server actions for staff |
| `src/lib/admin/staff.ts` | server-only: `getStaff`, `requireStaff` |
| `src/app/admin/layout.tsx`, `src/app/admin/pedidos/page.tsx`, `src/app/admin/pedidos/[id]/page.tsx` | admin pages |
| `src/components/orders/stage-stepper.tsx` | stepper used by admin and customer pages |
| `src/components/admin/order-actions.tsx`, `src/components/admin/resend-button.tsx` | client buttons |
| `vitest.db.config.mts`, `src/test/server-only-stub.ts`, `src/test/load-env.ts`, `*.db.test.ts` | DB-level tests against staging (local only) |
| `e2e/admin.spec.ts`, `e2e/fixtures/db.ts` | e2e |

---

### Task 1: Stage machine and formatting helpers (pure)

**Files:**
- Create: `src/lib/orders/stages.ts`, `src/lib/orders/stages.test.ts`
- Create: `src/lib/orders/format.ts`, `src/lib/orders/format.test.ts`

**Interfaces:**
- Produces: `STAGES`, `Stage`, `MAIN_STAGES`, `STAGE_LABEL`, `EVENT_KINDS`,
  `EventKind`, `isStage(v: unknown): v is Stage`,
  `nextStage(s: Stage): Stage | null`,
  `undoTarget(s: Stage, refundedFrom: Stage | null): Stage | null`,
  `canRefund(s: Stage): boolean`, `sendsEmail(k: EventKind): boolean`;
  `whatsAppLink(phone: string | null): string | null`,
  `timeAgo(date: Date, now?: Date): string`.

- [ ] **Step 1: Write the failing tests**

`src/lib/orders/stages.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  MAIN_STAGES,
  STAGES,
  STAGE_LABEL,
  canRefund,
  isStage,
  nextStage,
  sendsEmail,
  undoTarget,
} from "./stages";

describe("nextStage", () => {
  it("walks the main stages in order and stops at the end", () => {
    expect(nextStage("new")).toBe("in_production");
    expect(nextStage("in_production")).toBe("ready");
    expect(nextStage("ready")).toBe("delivered");
    expect(nextStage("delivered")).toBeNull();
    expect(nextStage("refunded")).toBeNull();
  });
});

describe("undoTarget", () => {
  it("goes back one main stage", () => {
    expect(undoTarget("new", null)).toBeNull();
    expect(undoTarget("in_production", null)).toBe("new");
    expect(undoTarget("ready", null)).toBe("in_production");
    expect(undoTarget("delivered", null)).toBe("ready");
  });
  it("returns a refunded order to where it was refunded from", () => {
    for (const from of MAIN_STAGES) {
      expect(undoTarget("refunded", from)).toBe(from);
    }
    expect(undoTarget("refunded", null)).toBeNull();
    expect(undoTarget("refunded", "refunded")).toBeNull();
  });
});

describe("canRefund", () => {
  it("allows every stage except refunded", () => {
    for (const s of MAIN_STAGES) expect(canRefund(s)).toBe(true);
    expect(canRefund("refunded")).toBe(false);
  });
});

describe("sendsEmail", () => {
  it("only paid and advance events email the customer", () => {
    expect(sendsEmail("paid")).toBe(true);
    expect(sendsEmail("advance")).toBe(true);
    expect(sendsEmail("undo")).toBe(false);
    expect(sendsEmail("refund")).toBe(false);
  });
});

describe("labels", () => {
  it("has a Spanish label for every stage", () => {
    expect(STAGE_LABEL).toEqual({
      new: "Nuevo",
      in_production: "En producción",
      ready: "Listo para recoger",
      delivered: "Entregado",
      refunded: "Reembolsado",
    });
    expect(STAGES.every(isStage)).toBe(true);
    expect(isStage("paid")).toBe(false);
  });
});
```

`src/lib/orders/format.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { timeAgo, whatsAppLink } from "./format";

describe("whatsAppLink", () => {
  it("uses E.164 numbers as they are", () => {
    expect(whatsAppLink("+52 81 1234 5678")).toBe(
      "https://wa.me/528112345678",
    );
  });
  it("adds Mexico's code to 10-digit numbers", () => {
    expect(whatsAppLink("81-1234-5678")).toBe("https://wa.me/528112345678");
  });
  it("returns null for missing or implausible numbers", () => {
    expect(whatsAppLink(null)).toBeNull();
    expect(whatsAppLink("12345")).toBeNull();
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  it("speaks Spanish at a sensible unit", () => {
    expect(timeAgo(new Date("2026-12-03T11:59:30Z"), now)).toBe("ahora");
    expect(timeAgo(new Date("2026-12-03T11:45:00Z"), now)).toBe(
      "hace 15 minutos",
    );
    expect(timeAgo(new Date("2026-12-03T10:00:00Z"), now)).toBe(
      "hace 2 horas",
    );
    expect(timeAgo(new Date("2026-12-01T12:00:00Z"), now)).toBe(
      "hace 2 días",
    );
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm test src/lib/orders/stages.test.ts src/lib/orders/format.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement**

`src/lib/orders/stages.ts`:

```ts
// Where a paid order is in the shop's work. Pure: shared by server code,
// pages and tests. Payment lives in order.status; this is order.stage.

export const STAGES = [
  "new",
  "in_production",
  "ready",
  "delivered",
  "refunded",
] as const;
export type Stage = (typeof STAGES)[number];

/** The normal path, in order. `refunded` sits outside it. */
export const MAIN_STAGES = [
  "new",
  "in_production",
  "ready",
  "delivered",
] as const satisfies readonly Stage[];

export const STAGE_LABEL: Record<Stage, string> = {
  new: "Nuevo",
  in_production: "En producción",
  ready: "Listo para recoger",
  delivered: "Entregado",
  refunded: "Reembolsado",
};

export const EVENT_KINDS = ["paid", "advance", "undo", "refund"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export function isStage(value: unknown): value is Stage {
  return (STAGES as readonly unknown[]).includes(value);
}

function mainIndex(stage: Stage): number {
  return (MAIN_STAGES as readonly Stage[]).indexOf(stage);
}

export function nextStage(stage: Stage): Stage | null {
  const i = mainIndex(stage);
  return i >= 0 && i < MAIN_STAGES.length - 1 ? MAIN_STAGES[i + 1] : null;
}

/** One step back; a refunded order goes back to the stage it was refunded from. */
export function undoTarget(
  stage: Stage,
  refundedFrom: Stage | null,
): Stage | null {
  if (stage === "refunded") {
    return refundedFrom && mainIndex(refundedFrom) >= 0 ? refundedFrom : null;
  }
  const i = mainIndex(stage);
  return i > 0 ? MAIN_STAGES[i - 1] : null;
}

export function canRefund(stage: Stage): boolean {
  return stage !== "refunded";
}

/** Whether an event of this kind emails the customer. */
export function sendsEmail(kind: EventKind): boolean {
  return kind === "paid" || kind === "advance";
}
```

`src/lib/orders/format.ts`:

```ts
// Small display helpers for order pages. Pure.

/** A wa.me link for a customer's phone; 10-digit numbers are Mexican. */
export function whatsAppLink(phone: string | null): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `52${digits}`;
  if (digits.length < 11 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

const rtf = new Intl.RelativeTimeFormat("es-MX", { numeric: "always" });

/** "hace 2 horas"; "ahora" under a minute. */
export function timeAgo(date: Date, now: Date = new Date()): string {
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "ahora";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}
```

- [ ] **Step 4: Run the tests**

Run: `pnpm test src/lib/orders/stages.test.ts src/lib/orders/format.test.ts`
Expected: PASS. If `timeAgo` output differs only by Node's ICU wording
(e.g. a non-breaking space), adjust the implementation, not the expected
Spanish text.

- [ ] **Step 5: Commit**

```bash
git add src/lib/orders/stages.ts src/lib/orders/stages.test.ts src/lib/orders/format.ts src/lib/orders/format.test.ts
git commit -m "Add the order stage machine and display helpers"
```

---

### Task 2: Schema, migration and `OrderRecord.stage`

**Files:**
- Modify: `src/lib/db/order-schema.ts`, `src/lib/db/design-file-schema.ts`
- Create: `drizzle/0005_<generated>.sql` (+ `drizzle/meta/*` changes)
- Modify: `src/lib/orders/types.ts`, `src/lib/orders/server.ts` (`getOrder`)
- Modify fixtures: `src/lib/orders/webhook.test.ts`, `src/lib/orders/email.test.ts`

**Interfaces:**
- Consumes: `Stage`, `STAGES`, `EVENT_KINDS` from Task 1.
- Produces: `order.stage` column, `orderEvent` table (Drizzle export
  `orderEvent`), `OrderRecord.stage: Stage`.

- [ ] **Step 1: Edit `src/lib/db/order-schema.ts`**

Add the import `uniqueIndex` to the `drizzle-orm/pg-core` import list. In
`order`, after `fulfillment`, add:

```ts
    /** Work stage once paid (src/lib/orders/stages.ts). */
    stage: text("stage").default("new").notNull(),
```

In `order`'s table callback add:

```ts
    index("order_stage_idx").on(table.stage),
    check(
      "order_stage_valid",
      sql`${table.stage} in ('new', 'in_production', 'ready', 'delivered', 'refunded')`,
    ),
```

At the end of the file add:

```ts
/** One stage change of a paid order, and whether its customer email went out. */
export const orderEvent = pgTable(
  "order_event",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    /** The stage the order moved to. */
    stage: text("stage").notNull(),
    /** The stage it left (null for the paid event). */
    fromStage: text("from_stage"),
    /** Null when the system wrote it (payment). */
    byUserId: text("by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    emailSentAt: timestamp("email_sent_at"),
    /** Short error message only. */
    emailError: text("email_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("order_event_order_id_idx").on(table.orderId),
    // At most one paid event per order, so webhook retries can't add more.
    uniqueIndex("order_event_one_paid_idx")
      .on(table.orderId)
      .where(sql`${table.kind} = 'paid'`),
    check(
      "order_event_kind_valid",
      sql`${table.kind} in ('paid', 'advance', 'undo', 'refund')`,
    ),
    check(
      "order_event_stage_valid",
      sql`${table.stage} in ('new', 'in_production', 'ready', 'delivered', 'refunded')`,
    ),
  ],
);
```

- [ ] **Step 2: Edit `src/lib/db/design-file-schema.ts`**

Change `ownerUserId`'s `onDelete: "cascade"` to `onDelete: "set null"` and
replace the `design_file_one_owner` check with:

```ts
    // A deleted user's files stay (ordered ones are still needed by staff),
    // ownerless. A file never has two owners.
    check(
      "design_file_not_two_owners",
      sql`not (${table.ownerUserId} is not null and ${table.ownerGuestId} is not null)`,
    ),
```

Update the comment above `ownerUserId` if it says files are deleted with the
user.

- [ ] **Step 3: Generate and review the migration**

Run: `pnpm db:generate < /dev/null`
Expected: a new `drizzle/0005_*.sql` that only: adds `order.stage` with
default, its index and check; creates `order_event` with FKs, indexes and
checks; drops `design_file_one_owner` and adds
`design_file_not_two_owners`; drops and re-adds the
`design_file_owner_user_id_user_id_fk` FK with `ON DELETE set null`. Nothing
else (no drops of tables/columns). If drizzle-kit prompts, stop and report.

- [ ] **Step 4: Apply to staging**

Run: `pnpm db:migrate`
Expected: success.

- [ ] **Step 5: Add `stage` to `OrderRecord`**

In `src/lib/orders/types.ts` add `import type { Stage } from "./stages";`
and, in `OrderRecord` after `status`, `stage: Stage;`.

In `src/lib/orders/server.ts` `getOrder`, add after `status`:

```ts
    stage: isStage(row.stage) ? row.stage : "new",
```

with `import { isStage } from "./stages";`.

Add `stage: "new",` to the order fixtures in
`src/lib/orders/webhook.test.ts` (`makeOrder`) and
`src/lib/orders/email.test.ts` (`order`).

- [ ] **Step 6: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add src/lib/db/order-schema.ts src/lib/db/design-file-schema.ts drizzle src/lib/orders/types.ts src/lib/orders/server.ts src/lib/orders/webhook.test.ts src/lib/orders/email.test.ts
git commit -m "Add order stages, order events, and keep design files when a user is deleted"
```

---

### Task 3: Customer email and a shared sender

**Files:**
- Create: `src/lib/orders/email-parts.ts`
- Modify: `src/lib/orders/email.ts` (import shared parts; behavior unchanged)
- Create: `src/lib/orders/customer-email.ts`, `src/lib/orders/customer-email.test.ts`
- Create: `src/lib/orders/mail.ts`
- Modify: `src/lib/orders/notify.ts` (`sendShopEmail` uses `sendEmail`)

**Interfaces:**
- Consumes: `OrderRecord` (with `stage`), `orderLabel`, `Stage`.
- Produces:
  - `email-parts.ts`: `C`, `FONT`, `escapeHtml(text: string): string`,
    `button(href: string, label: string): string`.
  - `customer-email.ts`: `type EmailStage = Exclude<Stage, "refunded">`,
    `renderCustomerEmail(order: OrderRecord, stage: EmailStage, opts: { origin: string }): { subject: string; html: string; text: string }`.
  - `mail.ts`: `type SendResult = { ok: true } | { ok: false; error: string }`,
    `sendEmail(msg: { to: string; subject: string; html: string; text: string }): Promise<SendResult>`.

- [ ] **Step 1: Extract shared parts**

Create `src/lib/orders/email-parts.ts` and move `escapeHtml`, `C`, `FONT`
and `button` out of `email.ts` into it unchanged, exported:

```ts
// Pieces shared by the shop and customer emails. Pure.

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Palette "D · Confianza" as hex (email clients don't support oklch or variables).
export const C = {
  primary: "#2955d3",
  accent: "#2ebbe8",
  text: "#171f2e",
  muted: "#6d7279",
  page: "#f6f9fc",
  card: "#ffffff",
  border: "#e0e5ed",
};

// Single quotes: this goes inside style="…" attributes.
export const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px"><tr><td style="background:${C.primary};border-radius:8px"><a href="${href}" style="display:inline-block;padding:9px 16px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;
}
```

In `email.ts`, delete those four definitions and add
`import { C, FONT, button, escapeHtml } from "./email-parts";`.
`formatCentavos` stays in `email.ts`. Run `pnpm test src/lib/orders/email.test.ts`
→ PASS (unchanged behavior).

- [ ] **Step 2: Write the failing customer email test**

`src/lib/orders/customer-email.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { renderCustomerEmail } from "./customer-email";
import type { OrderRecord } from "./types";

const order: OrderRecord = {
  id: "0b6f7c1e-0000-4000-8000-000000000001",
  number: 1042,
  status: "paid",
  stage: "new",
  ownerUserId: null,
  ownerGuestId: "g1",
  email: "cliente@example.com",
  name: "Ana <b>López</b>",
  phone: "+528112345678",
  totalCentavos: 123400,
  stripePaymentIntentId: "pi_123",
  notifiedAt: null,
  createdAt: new Date("2026-12-02T18:00:00Z"),
  paidAt: new Date("2026-12-02T18:01:00Z"),
  lines: [
    {
      cartLineId: "l1",
      position: 0,
      kind: "digital-label",
      title: "Etiquetas <i>personalizadas</i>",
      details: ["Satín brillante", "2 in × 2 in"],
      quantity: 2,
      unitCentavos: 61700,
      designFileId: "f1",
    },
  ],
};
const opts = { origin: "https://etiquetaya.example" };

describe("renderCustomerEmail", () => {
  it("has the exact subject for every stage", () => {
    expect(renderCustomerEmail(order, "new", opts).subject).toBe(
      "Recibimos tu pedido EY-1042",
    );
    expect(renderCustomerEmail(order, "in_production", opts).subject).toBe(
      "Tu pedido EY-1042 está en producción",
    );
    expect(renderCustomerEmail(order, "ready", opts).subject).toBe(
      "Tu pedido EY-1042 está listo",
    );
    expect(renderCustomerEmail(order, "delivered", opts).subject).toBe(
      "Tu pedido EY-1042 fue entregado",
    );
  });

  it("links back to the order page in HTML and text", () => {
    const { html, text } = renderCustomerEmail(order, "ready", opts);
    const url = `https://etiquetaya.example/pedido/${order.id}`;
    expect(html).toContain(`href="${url}"`);
    expect(html).toContain("Ver mi pedido");
    expect(text).toContain(url);
  });

  it("lists the lines and total only in the confirmation", () => {
    const confirmation = renderCustomerEmail(order, "new", opts);
    expect(confirmation.html).toContain("$1,234.00");
    expect(confirmation.text).toContain("$1,234.00");
    const later = renderCustomerEmail(order, "in_production", opts);
    expect(later.html).not.toContain("$1,234.00");
  });

  it("escapes customer-provided text", () => {
    const { html } = renderCustomerEmail(order, "new", opts);
    expect(html).not.toContain("<i>personalizadas</i>");
    expect(html).toContain("&lt;i&gt;personalizadas&lt;/i&gt;");
  });

  it("never breaks a style attribute with double quotes", () => {
    const { html } = renderCustomerEmail(order, "new", opts);
    for (const [, style] of html.matchAll(/style="([^"]*)"/g)) {
      expect(style).not.toContain('"');
    }
    expect(html).toContain("'Segoe UI'");
  });

  it("does not link staff-only design downloads", () => {
    const { html, text } = renderCustomerEmail(order, "new", opts);
    expect(html).not.toContain("/api/design-files/");
    expect(text).not.toContain("/api/design-files/");
  });
});
```

Run: `pnpm test src/lib/orders/customer-email.test.ts` → FAIL (no module).

- [ ] **Step 3: Implement `src/lib/orders/customer-email.ts`**

```ts
// The emails a customer gets as their order moves. Pure: subject, HTML, text.
import { formatCentavos } from "./email";
import { C, FONT, button, escapeHtml } from "./email-parts";
import type { Stage } from "./stages";
import { orderLabel, type OrderRecord } from "./types";

export type EmailStage = Exclude<Stage, "refunded">;

const COPY: Record<
  EmailStage,
  { subject: (label: string) => string; heading: string; message: string }
> = {
  new: {
    subject: (l) => `Recibimos tu pedido ${l}`,
    heading: "¡Gracias por tu pedido!",
    message:
      "Recibimos tu pago. Te avisaremos cuando tu pedido entre a producción.",
  },
  in_production: {
    subject: (l) => `Tu pedido ${l} está en producción`,
    heading: "Tu pedido está en producción",
    message: "Ya estamos imprimiendo tus etiquetas. Te avisaremos cuando esté listo.",
  },
  ready: {
    subject: (l) => `Tu pedido ${l} está listo`,
    heading: "Tu pedido está listo",
    message: "Te contactaremos para coordinar la entrega.",
  },
  delivered: {
    subject: (l) => `Tu pedido ${l} fue entregado`,
    heading: "Tu pedido fue entregado",
    message: "Gracias por comprar en EtiquetaYa. Si necesitas algo más, escríbenos.",
  },
};

export function renderCustomerEmail(
  order: OrderRecord,
  stage: EmailStage,
  opts: { origin: string },
): { subject: string; html: string; text: string } {
  const label = orderLabel(order.number);
  const copy = COPY[stage];
  const orderUrl = `${opts.origin}/pedido/${encodeURIComponent(order.id)}`;
  const total = formatCentavos(order.totalCentavos);
  const withLines = stage === "new";

  const secondary = `font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}`;
  const body = `font-family:${FONT};font-size:15px;line-height:22px;color:${C.text}`;

  const lineRows = order.lines
    .map(
      (line) =>
        `<tr><td style="padding:12px 0;border-top:1px solid ${C.border};vertical-align:top"><div style="${body};font-weight:700">${escapeHtml(line.title)}</div><div style="${secondary}">${escapeHtml(line.details.join(" · "))}</div><div style="${secondary}">Cantidad: ${line.quantity}</div></td><td align="right" style="padding:12px 0 12px 12px;border-top:1px solid ${C.border};vertical-align:top;white-space:nowrap;${body};font-weight:600">${formatCentavos(line.unitCentavos * line.quantity)}</td></tr>`,
    )
    .join("");
  const summary = withLines
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px">${lineRows}<tr><td style="padding-top:12px;border-top:2px solid ${C.border};${body}">Total (IVA incluido)</td><td align="right" style="padding-top:12px;border-top:2px solid ${C.border};font-family:${FONT};font-size:20px;font-weight:700;color:${C.text}">${total}</td></tr></table>`
    : "";

  const html = `<!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(copy.subject(label))}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${escapeHtml(copy.message)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="background:${C.primary};border-radius:12px 12px 0 0;padding:20px 24px;border-bottom:3px solid ${C.accent}"><div style="font-family:${FONT};font-size:22px;font-weight:700;color:#ffffff">EtiquetaYa</div><div style="font-family:${FONT};font-size:14px;color:#ffffff">Pedido ${label}</div></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-top:0;border-radius:0 0 12px 12px;padding:24px">
<div style="font-family:${FONT};font-size:20px;line-height:28px;font-weight:700;color:${C.text}">${escapeHtml(copy.heading)}</div>
<p style="${body};margin:8px 0 0">${escapeHtml(copy.message)}</p>
${summary}
${button(orderUrl, "Ver mi pedido")}
</td></tr>
<tr><td align="center" style="padding:16px 12px;${secondary};font-size:12px">EtiquetaYa · Monterrey, N.L.</td></tr>
</table></td></tr></table>
</body></html>`;

  const text = [
    `${copy.heading} · Pedido ${label}`,
    "",
    copy.message,
    ...(withLines
      ? [
          "",
          ...order.lines.flatMap((line) => [
            `- ${line.title}`,
            ...(line.details.length ? [`  ${line.details.join(" · ")}`] : []),
            `  Cantidad: ${line.quantity} · ${formatCentavos(line.unitCentavos * line.quantity)}`,
          ]),
          "",
          `Total (IVA incluido): ${total}`,
        ]
      : []),
    "",
    `Ver mi pedido: ${orderUrl}`,
    "",
    "EtiquetaYa · Monterrey, N.L.",
  ].join("\n");

  return { subject: copy.subject(label), html, text };
}
```

Run: `pnpm test src/lib/orders/customer-email.test.ts` → PASS.

- [ ] **Step 4: Create the sender `src/lib/orders/mail.ts`**

```ts
import "server-only";
import { Resend } from "resend";

export type SendResult = { ok: true } | { ok: false; error: string };

const MAX_ERROR = 200;

/** Sends one email through Resend. Never throws; errors come back short. */
export async function sendEmail(msg: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Correo no configurado" };
  const from = process.env.ORDER_FROM_EMAIL ?? "onboarding@resend.dev";
  try {
    const { error } = await new Resend(key).emails.send({
      from: `EtiquetaYa <${from}>`,
      ...msg,
    });
    if (error) return { ok: false, error: error.message.slice(0, MAX_ERROR) };
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    return { ok: false, error: message.slice(0, MAX_ERROR) };
  }
}
```

- [ ] **Step 5: Refactor `sendShopEmail` in `src/lib/orders/notify.ts` onto `sendEmail`**

Replace the body so behavior is the same (missing config logged and `false`;
send failure logged and `false`; after a successful send, `markNotified`
failures are logged and still `true`):

```ts
import "server-only";
import { stripeTestMode } from "@/lib/stripe/server";
import { renderShopEmail } from "./email";
import { sendEmail } from "./mail";
import { markNotified } from "./server";
import type { OrderRecord } from "./types";

/** Sends the new-order email to the shop; false (and logged) on any failure. */
export async function sendShopEmail(
  paid: OrderRecord,
  origin: string,
): Promise<boolean> {
  const to = process.env.ORDER_NOTIFY_EMAIL;
  if (!process.env.RESEND_API_KEY || !to) {
    console.error(
      "orders: RESEND_API_KEY or ORDER_NOTIFY_EMAIL missing; shop email not sent",
    );
    return false;
  }
  const { subject, html, text } = renderShopEmail(paid, {
    origin,
    stripeTestMode: stripeTestMode(),
  });
  const sent = await sendEmail({ to, subject, html, text });
  if (!sent.ok) {
    console.error("orders: shop email failed:", sent.error);
    return false;
  }
  // Sent: never report failure from here on, or the webhook's retry would
  // send the email again.
  try {
    await markNotified(paid.id);
  } catch (error) {
    console.error("orders: shop email sent but not marked notified:", error);
  }
  return true;
}
```

- [ ] **Step 6: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/orders/email-parts.ts src/lib/orders/email.ts src/lib/orders/customer-email.ts src/lib/orders/customer-email.test.ts src/lib/orders/mail.ts src/lib/orders/notify.ts
git commit -m "Add customer order emails and a shared Resend sender"
```

---

### Task 4: Order events on the server, with DB-level tests

**Files:**
- Create: `src/lib/orders/events.ts`
- Modify: `src/lib/orders/notify.ts` (add `sendStageEmail`, `sendPaidConfirmation`)
- Create: `vitest.db.config.mts`, `src/test/server-only-stub.ts`, `src/test/load-env.ts`
- Modify: `vitest.config.mts` (exclude `*.db.test.ts`), `package.json` (`test:db` script)
- Create: `src/lib/orders/events.db.test.ts`, `src/lib/db/delete-user.db.test.ts`,
  `src/lib/design-files/server.db.test.ts`

**Interfaces:**
- Consumes: `orderEvent`, `order`, `user`, `designFile`, `orderLine` tables;
  `Stage`, `EventKind`, `isStage`, `sendsEmail`; `getOrder`;
  `renderCustomerEmail`, `EmailStage`; `sendEmail`.
- Produces (`events.ts`, server-only):
  - `interface OrderEventRecord { id: string; kind: EventKind; stage: Stage; fromStage: Stage | null; byName: string | null; emailSentAt: Date | null; emailError: string | null; createdAt: Date }`
  - `ensurePaidEvent(orderId: string): Promise<void>`
  - `getPaidEvent(orderId: string): Promise<{ id: string; emailSentAt: Date | null } | null>`
  - `getEvent(eventId: string): Promise<{ id: string; orderId: string; kind: EventKind; stage: Stage; emailSentAt: Date | null } | null>`
  - `listEvents(orderId: string): Promise<OrderEventRecord[]>`
  - `latestRefundFrom(orderId: string): Promise<Stage | null>`
  - `moveStage(input: { orderId: string; from: Stage; to: Stage; kind: "advance" | "undo" | "refund"; byUserId: string }): Promise<string | null>` (new event id, or null when stale)
  - `markEventEmailed(eventId: string): Promise<void>`
  - `recordEventEmailError(eventId: string, error: string): Promise<void>`
- Produces (`notify.ts`):
  - `sendStageEmail(eventId: string, origin: string): Promise<boolean>`
  - `sendPaidConfirmation(orderId: string, origin: string): Promise<boolean>`

- [ ] **Step 1: Implement `src/lib/orders/events.ts`**

```ts
import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { orderEvent, user } from "@/lib/db/schema";
import { isStage, type EventKind, type Stage } from "./stages";

const idSchema = z.uuid();

export interface OrderEventRecord {
  id: string;
  kind: EventKind;
  stage: Stage;
  fromStage: Stage | null;
  byName: string | null;
  emailSentAt: Date | null;
  emailError: string | null;
  createdAt: Date;
}

/** The payment event (stage new); a second call does nothing. */
export async function ensurePaidEvent(orderId: string): Promise<void> {
  await getDb()
    .insert(orderEvent)
    .values({
      id: crypto.randomUUID(),
      orderId,
      kind: "paid",
      stage: "new",
    })
    .onConflictDoNothing();
}

export async function getPaidEvent(orderId: string) {
  const [row] = await getDb()
    .select({ id: orderEvent.id, emailSentAt: orderEvent.emailSentAt })
    .from(orderEvent)
    .where(and(eq(orderEvent.orderId, orderId), eq(orderEvent.kind, "paid")))
    .limit(1);
  return row ?? null;
}

export async function getEvent(eventId: string) {
  if (!idSchema.safeParse(eventId).success) return null;
  const [row] = await getDb()
    .select({
      id: orderEvent.id,
      orderId: orderEvent.orderId,
      kind: orderEvent.kind,
      stage: orderEvent.stage,
      emailSentAt: orderEvent.emailSentAt,
    })
    .from(orderEvent)
    .where(eq(orderEvent.id, eventId))
    .limit(1);
  if (!row || !isStage(row.stage)) return null;
  return { ...row, kind: row.kind as EventKind, stage: row.stage };
}

export async function listEvents(orderId: string): Promise<OrderEventRecord[]> {
  const rows = await getDb()
    .select({
      id: orderEvent.id,
      kind: orderEvent.kind,
      stage: orderEvent.stage,
      fromStage: orderEvent.fromStage,
      byName: user.name,
      emailSentAt: orderEvent.emailSentAt,
      emailError: orderEvent.emailError,
      createdAt: orderEvent.createdAt,
    })
    .from(orderEvent)
    .leftJoin(user, eq(user.id, orderEvent.byUserId))
    .where(eq(orderEvent.orderId, orderId))
    .orderBy(asc(orderEvent.createdAt));
  return rows.map((r) => ({
    ...r,
    kind: r.kind as EventKind,
    stage: isStage(r.stage) ? r.stage : "new",
    fromStage: isStage(r.fromStage) ? r.fromStage : null,
  }));
}

/** The stage a refunded order was refunded from (latest refund event). */
export async function latestRefundFrom(orderId: string): Promise<Stage | null> {
  const [row] = await getDb()
    .select({ fromStage: orderEvent.fromStage })
    .from(orderEvent)
    .where(and(eq(orderEvent.orderId, orderId), eq(orderEvent.kind, "refund")))
    .orderBy(desc(orderEvent.createdAt))
    .limit(1);
  return isStage(row?.fromStage) ? row.fromStage : null;
}

/**
 * Moves a paid order from `from` to `to` and records the event, in one
 * statement: if the order is no longer at `from`, nothing is written and
 * this returns null.
 */
export async function moveStage(input: {
  orderId: string;
  from: Stage;
  to: Stage;
  kind: "advance" | "undo" | "refund";
  byUserId: string;
}): Promise<string | null> {
  const id = crypto.randomUUID();
  const result = await getDb().execute(sql`
    with moved as (
      update "order" set stage = ${input.to}
      where id = ${input.orderId} and status = 'paid' and stage = ${input.from}
      returning id
    )
    insert into order_event (id, order_id, kind, stage, from_stage, by_user_id)
    select ${id}, moved.id, ${input.kind}, ${input.to}, ${input.from}, ${input.byUserId}
    from moved
    returning id`);
  return result.rows.length > 0 ? id : null;
}

export async function markEventEmailed(eventId: string): Promise<void> {
  await getDb()
    .update(orderEvent)
    .set({ emailSentAt: new Date(), emailError: null })
    .where(and(eq(orderEvent.id, eventId), isNull(orderEvent.emailSentAt)));
}

export async function recordEventEmailError(
  eventId: string,
  error: string,
): Promise<void> {
  await getDb()
    .update(orderEvent)
    .set({ emailError: error.slice(0, 200) })
    .where(and(eq(orderEvent.id, eventId), isNull(orderEvent.emailSentAt)));
}
```

- [ ] **Step 2: Add the customer email senders to `src/lib/orders/notify.ts`**

Append (and add the imports `renderCustomerEmail` from
`./customer-email`, `getEvent, getPaidEvent, markEventEmailed, recordEventEmailError`
from `./events`, `sendsEmail` from `./stages`, and `getOrder` alongside
`markNotified` from `./server`):

```ts
/**
 * Sends the customer email for a paid/advance event once. True when it was
 * sent now or already; false (error stored on the event) otherwise.
 */
export async function sendStageEmail(
  eventId: string,
  origin: string,
): Promise<boolean> {
  const event = await getEvent(eventId);
  if (!event || !sendsEmail(event.kind) || event.stage === "refunded") {
    return false;
  }
  if (event.emailSentAt) return true;
  const order = await getOrder(event.orderId);
  if (!order) return false;
  if (!order.email) {
    await recordEventEmailError(event.id, "Sin correo del cliente");
    return false;
  }
  const { subject, html, text } = renderCustomerEmail(order, event.stage, {
    origin,
  });
  const sent = await sendEmail({ to: order.email, subject, html, text });
  if (!sent.ok) {
    console.error(`orders: customer email failed for ${order.id}:`, sent.error);
    await recordEventEmailError(event.id, sent.error);
    return false;
  }
  try {
    await markEventEmailed(event.id);
  } catch (error) {
    console.error("orders: customer email sent but not marked:", error);
  }
  return true;
}

/** The confirmation after payment, unless it already went out. */
export async function sendPaidConfirmation(
  orderId: string,
  origin: string,
): Promise<boolean> {
  const paidEvent = await getPaidEvent(orderId);
  if (!paidEvent) return false;
  if (paidEvent.emailSentAt) return true;
  return sendStageEmail(paidEvent.id, origin);
}
```

- [ ] **Step 3: Set up DB-level tests (local only, against staging)**

`src/test/server-only-stub.ts`:

```ts
// Vitest stand-in for the "server-only" guard (DB tests import server code).
export {};
```

`src/test/load-env.ts`:

```ts
// DB tests read DATABASE_URL from .env.local (never printed).
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: the DB tests skip themselves.
}
```

`vitest.db.config.mts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// DB-level tests: real queries against the database in .env.local (staging).
// Local only; each test creates its own rows and deletes them.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./src/test/server-only-stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    setupFiles: ["./src/test/load-env.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
```

In `vitest.config.mts`, import `configDefaults` from `vitest/config` and add
to `test`: `exclude: [...configDefaults.exclude, "src/**/*.db.test.ts"],`.

In `package.json` scripts, after `"test:watch"`, add:
`"test:db": "vitest run --config vitest.db.config.mts",`

- [ ] **Step 4: Write the DB tests**

`src/lib/orders/events.db.test.ts`:

```ts
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { order, orderEvent, user } from "@/lib/db/schema";
import {
  ensurePaidEvent,
  latestRefundFrom,
  listEvents,
  moveStage,
} from "./events";

const hasDb = Boolean(process.env.DATABASE_URL);
const userId = crypto.randomUUID();
const orderIds: string[] = [];

async function makeOrder(status: "paid" | "pending" = "paid") {
  const id = crypto.randomUUID();
  orderIds.push(id);
  await getDb().insert(order).values({
    id,
    status,
    ownerGuestId: crypto.randomUUID(),
    totalCentavos: 1000,
  });
  return id;
}

describe.skipIf(!hasDb)("order events (database)", () => {
  beforeAll(async () => {
    await getDb()
      .insert(user)
      .values({ id: userId, name: "Staff DB test", email: `${userId}@example.com`, role: "staff" });
  });
  afterAll(async () => {
    for (const id of orderIds) {
      await getDb().delete(order).where(eq(order.id, id));
    }
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("lets exactly one of two simultaneous moves win", async () => {
    const id = await makeOrder();
    const move = () =>
      moveStage({ orderId: id, from: "new", to: "in_production", kind: "advance", byUserId: userId });
    const results = await Promise.all([move(), move()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const [row] = await getDb().select().from(order).where(eq(order.id, id));
    expect(row.stage).toBe("in_production");
    const events = await getDb().select().from(orderEvent).where(eq(orderEvent.orderId, id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "advance", stage: "in_production", fromStage: "new" });
  });

  it("does not move an order that isn't paid", async () => {
    const id = await makeOrder("pending");
    expect(
      await moveStage({ orderId: id, from: "new", to: "in_production", kind: "advance", byUserId: userId }),
    ).toBeNull();
  });

  it("records one paid event however many times it is ensured", async () => {
    const id = await makeOrder();
    await ensurePaidEvent(id);
    await ensurePaidEvent(id);
    const events = await listEvents(id);
    expect(events.filter((e) => e.kind === "paid")).toHaveLength(1);
  });

  it("remembers where a refund came from", async () => {
    const id = await makeOrder();
    await moveStage({ orderId: id, from: "new", to: "in_production", kind: "advance", byUserId: userId });
    await moveStage({ orderId: id, from: "in_production", to: "refunded", kind: "refund", byUserId: userId });
    expect(await latestRefundFrom(id)).toBe("in_production");
    const events = await listEvents(id);
    expect(events.at(-1)?.byName).toBe("Staff DB test");
  });
});
```

`src/lib/db/delete-user.db.test.ts`:

```ts
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { designFile, order, orderLine, user } from "@/lib/db/schema";

const hasDb = Boolean(process.env.DATABASE_URL);
const userId = crypto.randomUUID();
const fileId = crypto.randomUUID();
const orderId = crypto.randomUUID();

describe.skipIf(!hasDb)("deleting a user (database)", () => {
  afterAll(async () => {
    await getDb().delete(order).where(eq(order.id, orderId));
    await getDb().delete(designFile).where(eq(designFile.id, fileId));
    await getDb().delete(user).where(eq(user.id, userId));
  });

  it("works when their design is in a paid order, and keeps the file", async () => {
    const db = getDb();
    await db.insert(user).values({ id: userId, name: "Delete DB test", email: `${userId}@example.com` });
    await db.insert(designFile).values({
      id: fileId,
      ownerUserId: userId,
      pathname: `designs/${fileId}.pdf`,
      fileName: "x.pdf",
      format: "pdf",
      sizeBytes: 10,
    });
    await db.insert(order).values({ id: orderId, status: "paid", ownerUserId: userId, totalCentavos: 1000 });
    await db.insert(orderLine).values({
      id: crypto.randomUUID(),
      orderId,
      position: 0,
      cartLineId: crypto.randomUUID(),
      kind: "digital-label",
      config: {},
      title: "Etiquetas",
      details: [],
      quantity: 1,
      unitCentavos: 1000,
      designFileId: fileId,
    });

    await db.delete(user).where(eq(user.id, userId));

    const [file] = await db.select().from(designFile).where(eq(designFile.id, fileId));
    expect(file).toMatchObject({ ownerUserId: null, ownerGuestId: null });
    const [kept] = await db.select().from(order).where(eq(order.id, orderId));
    expect(kept.ownerUserId).toBeNull();
  });
});
```

`src/lib/design-files/server.db.test.ts` (mocks the session and cookies;
everything else is real):

```ts
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { designFile, order, orderLine, user } from "@/lib/db/schema";

let role: string | null = null;
vi.mock("@/lib/auth/server", () => ({
  getSession: async () =>
    role ? { user: { id: "someone-else", role } } : null,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

const { findViewableDesignFile } = await import("./server");

const hasDb = Boolean(process.env.DATABASE_URL);
const ownerId = crypto.randomUUID();
const orderedId = crypto.randomUUID();
const looseId = crypto.randomUUID();
const orderId = crypto.randomUUID();

function file(id: string) {
  return {
    id,
    ownerUserId: ownerId,
    pathname: `designs/${id}.pdf`,
    fileName: "x.pdf",
    format: "pdf",
    sizeBytes: 10,
  };
}

describe.skipIf(!hasDb)("findViewableDesignFile (database)", () => {
  beforeAll(async () => {
    const db = getDb();
    await db.insert(user).values({ id: ownerId, name: "Owner DB test", email: `${ownerId}@example.com` });
    await db.insert(designFile).values([file(orderedId), file(looseId)]);
    await db.insert(order).values({ id: orderId, status: "paid", ownerUserId: ownerId, totalCentavos: 1000 });
    await db.insert(orderLine).values({
      id: crypto.randomUUID(),
      orderId,
      position: 0,
      cartLineId: crypto.randomUUID(),
      kind: "digital-label",
      config: {},
      title: "Etiquetas",
      details: [],
      quantity: 1,
      unitCentavos: 1000,
      designFileId: orderedId,
    });
  });
  afterAll(async () => {
    const db = getDb();
    await db.delete(order).where(eq(order.id, orderId));
    await db.delete(designFile).where(eq(designFile.ownerUserId, ownerId));
    await db.delete(user).where(eq(user.id, ownerId));
  });
  beforeEach(() => {
    role = null;
  });

  it("lets staff open an ordered file", async () => {
    role = "staff";
    expect((await findViewableDesignFile(orderedId))?.id).toBe(orderedId);
    role = "owner";
    expect((await findViewableDesignFile(orderedId))?.id).toBe(orderedId);
  });
  it("hides a file nobody ordered, even from staff", async () => {
    role = "staff";
    expect(await findViewableDesignFile(looseId)).toBeNull();
  });
  it("hides ordered files from other customers and guests", async () => {
    role = "customer";
    expect(await findViewableDesignFile(orderedId)).toBeNull();
    role = null;
    expect(await findViewableDesignFile(orderedId)).toBeNull();
  });
});
```

- [ ] **Step 5: Run everything**

Run: `pnpm test:db`
Expected: all DB tests PASS (they need Task 2's migration on staging). If a
test fails, fix the code, not the expectation, unless the expectation
contradicts the spec.

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check`
Expected: PASS (the main `pnpm test` must not pick up `*.db.test.ts`).

- [ ] **Step 6: Commit**

```bash
git add src/lib/orders/events.ts src/lib/orders/notify.ts vitest.db.config.mts vitest.config.mts package.json src/test/server-only-stub.ts src/test/load-env.ts src/lib/orders/events.db.test.ts src/lib/db/delete-user.db.test.ts src/lib/design-files/server.db.test.ts
git commit -m "Record order stage changes and send the customer's step emails"
```

---

### Task 5: Confirmation email from the webhook

**Files:**
- Create: `src/lib/orders/on-paid.ts`, `src/lib/orders/on-paid.test.ts`
- Modify: `src/app/api/stripe/webhook/route.ts`

**Interfaces:**
- Consumes: `removeOrderedCartLines`, `ensurePaidEvent`, `sendShopEmail`,
  `sendPaidConfirmation`, `OrderRecord`.
- Produces: `interface PaidEffects { removeCartLines(o: OrderRecord): Promise<void>; ensurePaidEvent(orderId: string): Promise<void>; sendShopEmail(o: OrderRecord): Promise<boolean>; sendConfirmation(orderId: string): Promise<boolean>; log(message: string, error?: unknown): void }`,
  `runPaidEffects(order: OrderRecord, fx: PaidEffects): Promise<void>`.

- [ ] **Step 1: Write the failing test `src/lib/orders/on-paid.test.ts`**

```ts
import { describe, expect, it, vi } from "vitest";
import { runPaidEffects, type PaidEffects } from "./on-paid";
import type { OrderRecord } from "./types";

const order = {
  id: "o1",
  number: 1001,
  status: "paid",
  stage: "new",
  ownerUserId: "u1",
  ownerGuestId: null,
  email: "a@example.com",
  name: "Ana",
  phone: null,
  totalCentavos: 50000,
  stripePaymentIntentId: "pi_1",
  notifiedAt: null,
  createdAt: new Date(),
  paidAt: new Date(),
  lines: [],
} satisfies OrderRecord;

function fx(overrides: Partial<PaidEffects> = {}) {
  const calls: string[] = [];
  const effects: PaidEffects = {
    removeCartLines: vi.fn(async () => void calls.push("cart")),
    ensurePaidEvent: vi.fn(async () => void calls.push("event")),
    sendShopEmail: vi.fn(async () => (calls.push("shop"), true)),
    sendConfirmation: vi.fn(async () => (calls.push("customer"), true)),
    log: vi.fn(),
    ...overrides,
  };
  return { effects, calls };
}

describe("runPaidEffects", () => {
  it("records the event, emails the shop, then the customer", async () => {
    const { effects, calls } = fx();
    await runPaidEffects(order, effects);
    expect(calls).toEqual(["cart", "event", "shop", "customer"]);
  });

  it("skips the shop email once it was sent", async () => {
    const { effects, calls } = fx();
    await runPaidEffects({ ...order, notifiedAt: new Date() }, effects);
    expect(calls).toEqual(["cart", "event", "customer"]);
  });

  it("throws when the shop email fails, before emailing the customer", async () => {
    const { effects } = fx({ sendShopEmail: vi.fn(async () => false) });
    await expect(runPaidEffects(order, effects)).rejects.toThrow();
    expect(effects.sendConfirmation).not.toHaveBeenCalled();
  });

  it("never fails because of the customer email", async () => {
    const { effects } = fx({
      sendConfirmation: vi.fn(async () => {
        throw new Error("resend down");
      }),
    });
    await expect(runPaidEffects(order, effects)).resolves.toBeUndefined();
    expect(effects.log).toHaveBeenCalled();
  });
});
```

Run: `pnpm test src/lib/orders/on-paid.test.ts` → FAIL.

- [ ] **Step 2: Implement `src/lib/orders/on-paid.ts`**

```ts
// What happens once an order is paid. Pure orchestration; the webhook route
// passes in the real operations.
import type { OrderRecord } from "./types";

export interface PaidEffects {
  removeCartLines(order: OrderRecord): Promise<void>;
  ensurePaidEvent(orderId: string): Promise<void>;
  /** False when it could not be sent. */
  sendShopEmail(order: OrderRecord): Promise<boolean>;
  sendConfirmation(orderId: string): Promise<boolean>;
  log(message: string, error?: unknown): void;
}

/**
 * Throws only when the shop email fails, so Stripe redelivers the event and
 * the webhook's "paid but not notified" branch retries. The customer
 * confirmation is best effort: staff can resend it from the panel.
 */
export async function runPaidEffects(
  order: OrderRecord,
  fx: PaidEffects,
): Promise<void> {
  await fx.removeCartLines(order);
  await fx.ensurePaidEvent(order.id);
  if (!order.notifiedAt && !(await fx.sendShopEmail(order))) {
    throw new Error("orders: shop email not sent");
  }
  try {
    await fx.sendConfirmation(order.id);
  } catch (error) {
    fx.log(`orders: confirmation email failed for ${order.id}`, error);
  }
}
```

Run: `pnpm test src/lib/orders/on-paid.test.ts` → PASS.

- [ ] **Step 3: Use it in `src/app/api/stripe/webhook/route.ts`**

Replace the `onPaid` property with:

```ts
      onPaid: (paid) =>
        runPaidEffects(paid, {
          removeCartLines: removeOrderedCartLines,
          ensurePaidEvent,
          sendShopEmail: (o) => sendShopEmail(o, origin),
          sendConfirmation: (id) => sendPaidConfirmation(id, origin),
          log: (message, error) => console.error(message, error ?? ""),
        }),
```

and update imports: `sendPaidConfirmation` with `sendShopEmail` from
`@/lib/orders/notify`, `ensurePaidEvent` from `@/lib/orders/events`,
`runPaidEffects` from `@/lib/orders/on-paid`. Keep the comment about 500s
and Stripe retries next to the call.

- [ ] **Step 4: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check`
Expected: PASS (existing `webhook.test.ts` unchanged and passing).

- [ ] **Step 5: Commit**

```bash
git add src/lib/orders/on-paid.ts src/lib/orders/on-paid.test.ts src/app/api/stripe/webhook/route.ts
git commit -m "Send the customer a confirmation after payment"
```

---

### Task 6: Staff guard, admin queries and actions

**Files:**
- Create: `src/lib/admin/staff.ts`
- Create: `src/lib/orders/admin.ts`
- Create: `src/lib/orders/admin-actions.ts`
- Create: `src/lib/orders/search.ts`, `src/lib/orders/search.test.ts`

**Interfaces:**
- Consumes: `getSession`, `isStaffRole`, `getOrder`, `moveStage`,
  `latestRefundFrom`, `listEvents`, `sendStageEmail`, `sendShopEmail`,
  `requestOrigin`, stage helpers.
- Produces:
  - `staff.ts`: `getStaff(): Promise<{ userId: string; name: string } | null>`,
    `requireStaff(): Promise<{ userId: string; name: string }>` (calls `notFound()`).
  - `search.ts` (pure): `type OrderSearch = { kind: "number"; number: number } | { kind: "text"; pattern: string } | null`,
    `parseOrderSearch(q: string | undefined): OrderSearch`.
  - `admin.ts`: `interface AdminOrderRow { id: string; number: number; name: string | null; email: string | null; paidAt: Date | null; totalCentavos: number; stage: Stage; lineCount: number; emailProblem: boolean }`,
    `stageCounts(): Promise<Record<Stage, number>>`,
    `listAdminOrders(opts: { stage: Stage; q?: string; limit: number }): Promise<AdminOrderRow[]>`,
    `getAdminOrder(id: string): Promise<{ order: OrderRecord; events: OrderEventRecord[] } | null>` (paid only).
  - `admin-actions.ts`: `type AdminActionResult = { ok: true } | { ok: false; reason: "stale" | "email" | "invalid" }`;
    `advanceOrder(orderId: unknown, expected: unknown)`, `undoOrder(orderId: unknown, expected: unknown)`,
    `refundOrder(orderId: unknown, expected: unknown)`, `resendCustomerEmail(eventId: unknown)`,
    `resendShopEmail(orderId: unknown)` — all `Promise<AdminActionResult>`.

- [ ] **Step 1: Failing test for search parsing**

`src/lib/orders/search.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseOrderSearch } from "./search";

describe("parseOrderSearch", () => {
  it("reads order numbers with or without the EY prefix", () => {
    expect(parseOrderSearch("1042")).toEqual({ kind: "number", number: 1042 });
    expect(parseOrderSearch("EY-1042")).toEqual({ kind: "number", number: 1042 });
    expect(parseOrderSearch(" ey1042 ")).toEqual({ kind: "number", number: 1042 });
  });
  it("turns anything else into an escaped LIKE pattern", () => {
    expect(parseOrderSearch("ana")).toEqual({ kind: "text", pattern: "%ana%" });
    expect(parseOrderSearch("50%_off\\")).toEqual({
      kind: "text",
      pattern: "%50\\%\\_off\\\\%",
    });
  });
  it("ignores empty searches", () => {
    expect(parseOrderSearch(undefined)).toBeNull();
    expect(parseOrderSearch("   ")).toBeNull();
  });
});
```

Run → FAIL.

- [ ] **Step 2: Implement `src/lib/orders/search.ts`**

```ts
// What the admin search box means. Pure.

export type OrderSearch =
  | { kind: "number"; number: number }
  | { kind: "text"; pattern: string }
  | null;

export function parseOrderSearch(q: string | undefined): OrderSearch {
  const trimmed = q?.trim().slice(0, 100) ?? "";
  if (!trimmed) return null;
  const match = /^(?:ey-?)?(\d{1,9})$/i.exec(trimmed);
  if (match) return { kind: "number", number: Number(match[1]) };
  const escaped = trimmed.replace(/[\\%_]/g, (c) => `\\${c}`);
  return { kind: "text", pattern: `%${escaped}%` };
}
```

Run → PASS.

- [ ] **Step 3: `src/lib/admin/staff.ts`**

```ts
import "server-only";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import { isStaffRole } from "@/lib/design-files/access";

/** The signed-in shop staff member, or null for everyone else. */
export async function getStaff(): Promise<{ userId: string; name: string } | null> {
  const session = await getSession();
  if (!session || !isStaffRole(session.user.role)) return null;
  return { userId: session.user.id, name: session.user.name };
}

/** For /admin pages and actions: anyone who isn't staff gets the not-found page. */
export async function requireStaff() {
  const staff = await getStaff();
  if (!staff) notFound();
  return staff;
}
```

- [ ] **Step 4: `src/lib/orders/admin.ts`**

```ts
import "server-only";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { order, orderLine } from "@/lib/db/schema";
import { listEvents, type OrderEventRecord } from "./events";
import { parseOrderSearch } from "./search";
import { getOrder } from "./server";
import { STAGES, isStage, type Stage } from "./stages";
import type { OrderRecord } from "./types";

export interface AdminOrderRow {
  id: string;
  number: number;
  name: string | null;
  email: string | null;
  paidAt: Date | null;
  totalCentavos: number;
  stage: Stage;
  lineCount: number;
  emailProblem: boolean;
}

export async function stageCounts(): Promise<Record<Stage, number>> {
  const rows = await getDb()
    .select({ stage: order.stage, n: count() })
    .from(order)
    .where(eq(order.status, "paid"))
    .groupBy(order.stage);
  const counts = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const row of rows) if (isStage(row.stage)) counts[row.stage] = row.n;
  return counts;
}

/** Paid orders in one stage, newest first; a search looks across all stages. */
export async function listAdminOrders(opts: {
  stage: Stage;
  q?: string;
  limit: number;
}): Promise<AdminOrderRow[]> {
  const search = parseOrderSearch(opts.q);
  const filter =
    search?.kind === "number"
      ? eq(order.number, search.number)
      : search?.kind === "text"
        ? or(
            ilike(order.name, search.pattern),
            ilike(order.email, search.pattern),
            ilike(order.phone, search.pattern),
          )
        : eq(order.stage, opts.stage);
  const rows = await getDb()
    .select({
      id: order.id,
      number: order.number,
      name: order.name,
      email: order.email,
      paidAt: order.paidAt,
      totalCentavos: order.totalCentavos,
      stage: order.stage,
      lineCount: sql<number>`(select count(*)::int from ${orderLine} where ${orderLine.orderId} = ${order.id})`,
      emailProblem: sql<boolean>`(${order.notifiedAt} is null or exists (
        select 1 from order_event e
        where e.order_id = ${order.id}
          and e.kind in ('paid', 'advance')
          and e.email_sent_at is null))`,
    })
    .from(order)
    .where(and(eq(order.status, "paid"), filter))
    .orderBy(desc(order.paidAt))
    .limit(opts.limit);
  return rows.map((r) => ({ ...r, stage: isStage(r.stage) ? r.stage : "new" }));
}

/** A paid order with its history; null for anything else. */
export async function getAdminOrder(
  id: string,
): Promise<{ order: OrderRecord; events: OrderEventRecord[] } | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const found = await getOrder(id);
  if (!found || found.status !== "paid") return null;
  return { order: found, events: await listEvents(id) };
}
```

- [ ] **Step 5: `src/lib/orders/admin-actions.ts`**

```ts
"use server";

// Staff-only order actions. Each one re-checks the role; the client only
// sends ids and the stage it saw.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { requestOrigin } from "@/lib/stripe/server";
import { latestRefundFrom, moveStage } from "./events";
import { sendShopEmail, sendStageEmail } from "./notify";
import { getOrder } from "./server";
import { STAGES, canRefund, nextStage, undoTarget, type Stage } from "./stages";

export type AdminActionResult =
  | { ok: true }
  | { ok: false; reason: "stale" | "email" | "invalid" };

const moveInput = z.object({ orderId: z.uuid(), expected: z.enum(STAGES) });

function revalidate(orderId: string) {
  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/${orderId}`);
}

async function move(
  orderIdRaw: unknown,
  expectedRaw: unknown,
  kind: "advance" | "undo" | "refund",
): Promise<AdminActionResult> {
  const staff = await requireStaff();
  const parsed = moveInput.safeParse({ orderId: orderIdRaw, expected: expectedRaw });
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { orderId, expected } = parsed.data;

  let to: Stage | null;
  if (kind === "advance") to = nextStage(expected);
  else if (kind === "refund") to = canRefund(expected) ? "refunded" : null;
  else
    to = undoTarget(
      expected,
      expected === "refunded" ? await latestRefundFrom(orderId) : null,
    );
  if (!to) return { ok: false, reason: "invalid" };

  const eventId = await moveStage({
    orderId,
    from: expected,
    to,
    kind,
    byUserId: staff.userId,
  });
  revalidate(orderId);
  if (!eventId) return { ok: false, reason: "stale" };
  if (kind !== "advance") return { ok: true };
  const sent = await sendStageEmail(eventId, await requestOrigin());
  return sent ? { ok: true } : { ok: false, reason: "email" };
}

export async function advanceOrder(orderId: unknown, expected: unknown) {
  return move(orderId, expected, "advance");
}

export async function undoOrder(orderId: unknown, expected: unknown) {
  return move(orderId, expected, "undo");
}

export async function refundOrder(orderId: unknown, expected: unknown) {
  return move(orderId, expected, "refund");
}

export async function resendCustomerEmail(
  eventId: unknown,
): Promise<AdminActionResult> {
  await requireStaff();
  const parsed = z.uuid().safeParse(eventId);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const sent = await sendStageEmail(parsed.data, await requestOrigin());
  revalidatePath("/admin/pedidos", "layout");
  return sent ? { ok: true } : { ok: false, reason: "email" };
}

export async function resendShopEmail(
  orderId: unknown,
): Promise<AdminActionResult> {
  await requireStaff();
  const parsed = z.uuid().safeParse(orderId);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const found = await getOrder(parsed.data);
  if (!found || found.status !== "paid") return { ok: false, reason: "invalid" };
  if (found.notifiedAt) return { ok: true };
  const sent = await sendShopEmail(found, await requestOrigin());
  revalidate(found.id);
  return sent ? { ok: true } : { ok: false, reason: "email" };
}
```

- [ ] **Step 6: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`
Expected: PASS. (If `session.user.role` is not typed on `Session`, use
`isStaffRole((session.user as { role?: unknown }).role)` and say so in the
report.)

- [ ] **Step 7: Commit**

```bash
git add src/lib/admin/staff.ts src/lib/orders/admin.ts src/lib/orders/admin-actions.ts src/lib/orders/search.ts src/lib/orders/search.test.ts
git commit -m "Add the staff guard, admin order queries and actions"
```

---

### Task 7: Admin pages

**Files:**
- Create: `src/app/admin/layout.tsx`
- Create: `src/app/admin/pedidos/page.tsx`
- Create: `src/app/admin/pedidos/[id]/page.tsx`
- Create: `src/components/orders/stage-stepper.tsx`
- Create: `src/components/admin/order-actions.tsx`, `src/components/admin/resend-button.tsx`
- Modify: `src/components/site/user-menu.tsx` (staff link)

**Interfaces:**
- Consumes: everything from Task 6; `STAGE_LABEL`, `MAIN_STAGES`,
  `nextStage`, `undoTarget`, `canRefund`; `whatsAppLink`, `timeAgo`;
  `formatCentavos`; `orderLabel`; `stripeTestMode`.
- Produces: `StageStepper({ stage }: { stage: Stage })` (server-safe
  component; `data-testid="stage-stepper"`, current step has
  `aria-current="step"`).

- [ ] **Step 1: `src/components/orders/stage-stepper.tsx`**

```tsx
import { CheckIcon } from "lucide-react";
import { MAIN_STAGES, STAGE_LABEL, type Stage } from "@/lib/orders/stages";
import { cn } from "@/lib/utils";

/** Nuevo → En producción → Listo para recoger → Entregado (or "Reembolsado"). */
export function StageStepper({ stage }: { stage: Stage }) {
  if (stage === "refunded") {
    return (
      <p data-testid="stage-stepper" className="text-destructive font-medium">
        {STAGE_LABEL.refunded}
      </p>
    );
  }
  const current = MAIN_STAGES.indexOf(stage);
  return (
    <ol data-testid="stage-stepper" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {MAIN_STAGES.map((s, i) => (
        <li
          key={s}
          aria-current={i === current ? "step" : undefined}
          className={cn(
            "flex items-center gap-1.5",
            i < current && "text-muted-foreground",
            i === current && "text-brand font-semibold",
            i > current && "text-muted-foreground/60",
          )}
        >
          {i < current ? <CheckIcon className="size-4" aria-hidden /> : null}
          {STAGE_LABEL[s]}
          {i < MAIN_STAGES.length - 1 ? (
            <span aria-hidden className="text-muted-foreground/60 ml-1">→</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
```

(`text-brand` exists: the user menu uses `bg-brand`.)

- [ ] **Step 2: `src/app/admin/layout.tsx`**

```tsx
import type { Metadata } from "next";
import { requireStaff } from "@/lib/admin/staff";

export const metadata: Metadata = {
  title: "Panel · EtiquetaYa",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10 lg:px-8">{children}</main>;
}
```

- [ ] **Step 3: `src/app/admin/pedidos/page.tsx`**

Requirements (all must be met; the code below meets them):
- `searchParams`: `etapa` (a `Stage`, default `new`), `q`, `n` (page size,
  default 50, max 500).
- Calls `requireStaff()` itself too (layouts and pages render in parallel).
- Tabs are `Link`s to `?etapa=<stage>` with labels **Nuevos · En producción
  · Listos · Entregados · Reembolsados** and counts; the active tab has
  `aria-current="page"`.
- A GET `<form>` with `<input name="q" type="search" placeholder="Buscar por número, nombre, correo o teléfono">`
  (keeps `etapa` as a hidden input).
- Each row links to `/admin/pedidos/<id>` and shows `EY-<n>`, name (or
  email, or "Sin nombre"), `timeAgo(paidAt)` with the full date in `title`,
  "N producto(s)", total, and a red badge "Correo no enviado" when
  `emailProblem`. With a search, rows also show the stage label.
- Empty state: "No hay pedidos aquí." When `rows.length === limit`, a
  "Ver más" link to the same URL with `n` + 50.

```tsx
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
  const limit = Math.min(Math.max(Number(params.n) || PAGE, PAGE), 500);
  const [counts, rows] = await Promise.all([
    stageCounts(),
    listAdminOrders({ stage, q, limit }),
  ]);
  const more = new URLSearchParams({ etapa: stage, n: String(limit + PAGE) });
  if (q) more.set("q", q);

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Pedidos</h1>
      <nav aria-label="Etapas" className="flex flex-wrap gap-2">
        {STAGES.map((s) => (
          <Link
            key={s}
            href={`/admin/pedidos?etapa=${s}`}
            aria-current={!q && s === stage ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              !q && s === stage ? "bg-foreground text-background" : "hover:bg-muted",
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
                    {orderLabel(row.number)} · {row.name ?? row.email ?? "Sin nombre"}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {row.paidAt ? (
                      <time dateTime={row.paidAt.toISOString()} title={dateFormat.format(row.paidAt)}>
                        {timeAgo(row.paidAt)}
                      </time>
                    ) : null}
                    {" · "}
                    {row.lineCount} {row.lineCount === 1 ? "producto" : "productos"}
                    {q ? ` · ${STAGE_LABEL[row.stage]}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {row.emailProblem ? <Badge variant="destructive">Correo no enviado</Badge> : null}
                  <span className="font-semibold tabular-nums">{formatCentavos(row.totalCentavos)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length === limit ? (
        <Link href={`/admin/pedidos?${more}`} className="text-sm underline">
          Ver más
        </Link>
      ) : null}
    </>
  );
}
```

- [ ] **Step 4: Client buttons**

`src/components/admin/order-actions.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  advanceOrder,
  refundOrder,
  undoOrder,
  type AdminActionResult,
} from "@/lib/orders/admin-actions";
import { STAGE_LABEL, type Stage } from "@/lib/orders/stages";

const MESSAGES: Record<Exclude<AdminActionResult, { ok: true }>["reason"], string> = {
  stale: "Este pedido cambió. Recarga para ver su estado.",
  email: "Se guardó el cambio, pero el correo al cliente no se envió.",
  invalid: "No se pudo hacer ese cambio.",
};

export function OrderActions({
  orderId,
  stage,
  next,
  canUndo,
  canRefund,
}: {
  orderId: string;
  stage: Stage;
  next: Stage | null;
  canUndo: boolean;
  canRefund: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState<"undo" | "refund" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function run(action: () => Promise<AdminActionResult>) {
    setMessage(null);
    setConfirming(null);
    start(async () => {
      const result = await action();
      if (!result.ok) setMessage(MESSAGES[result.reason]);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {next ? (
          <Button disabled={pending} onClick={() => run(() => advanceOrder(orderId, stage))}>
            Pasar a {STAGE_LABEL[next]}
          </Button>
        ) : null}
        {canUndo && confirming !== "undo" ? (
          <Button variant="outline" disabled={pending} onClick={() => setConfirming("undo")}>
            Deshacer
          </Button>
        ) : null}
        {canRefund && confirming !== "refund" ? (
          <Button variant="ghost" disabled={pending} onClick={() => setConfirming("refund")}>
            Marcar reembolsado
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <div role="group" aria-label="Confirmar" className="bg-muted flex flex-wrap items-center gap-2 rounded-xl p-3 text-sm">
          <span>
            {confirming === "undo"
              ? "¿Regresar el pedido un paso? No se envía correo."
              : "¿Marcar como reembolsado? Haz el reembolso en Stripe; aquí solo se registra."}
          </span>
          <Button
            size="sm"
            variant={confirming === "refund" ? "destructive" : "default"}
            disabled={pending}
            onClick={() =>
              run(() => (confirming === "undo" ? undoOrder(orderId, stage) : refundOrder(orderId, stage)))
            }
          >
            Confirmar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
            Cancelar
          </Button>
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}
```

(If `Button` has no `destructive` variant, use `default`; check
`src/components/ui/button.tsx`.)

`src/components/admin/resend-button.tsx`:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  resendCustomerEmail,
  resendShopEmail,
} from "@/lib/orders/admin-actions";

export function ResendButton({ target }: { target: { eventId: string } | { orderId: string } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result =
              "eventId" in target
                ? await resendCustomerEmail(target.eventId)
                : await resendShopEmail(target.orderId);
            setFailed(!result.ok);
            router.refresh();
          })
        }
      >
        {pending ? "Enviando…" : "Reenviar"}
      </Button>
      {failed ? <span className="text-destructive text-xs">No se pudo enviar.</span> : null}
    </span>
  );
}
```

- [ ] **Step 5: `src/app/admin/pedidos/[id]/page.tsx`**

Requirements: `requireStaff()`; `getAdminOrder(id)` → `notFound()` when
null; sections **Cliente**, **Productos**, **Pago**, **Historial** as in the
spec; the WhatsApp link only when `whatsAppLink(phone)` is non-null; design
thumbnail `<img src="/api/design-files/<id>/thumbnail">` (plain `img`, with
`alt=""`, `loading="lazy"`; add an eslint-disable comment for
`@next/next/no-img-element` if lint requires) and "Descargar diseño" link to
`/api/design-files/<id>`; "Ver en Stripe" to
`https://dashboard.stripe.com/${stripeTestMode() ? "test/" : ""}payments/<pi>`
when `stripePaymentIntentId`; history rows show `STAGE_LABEL[stage]`, a kind
word (Pago / Avance / Deshacer / Reembolso), `byName ?? "Sistema"`, the date,
and the email state ("Correo enviado" / "No enviado" + `emailError` +
`<ResendButton target={{ eventId }} />` / "Sin correo"); a "Correo a la
tienda" row: "Enviado" or "No enviado" + `<ResendButton target={{ orderId }} />`.
A link "← Pedidos" back to `/admin/pedidos?etapa=<stage>`.

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderActions } from "@/components/admin/order-actions";
import { ResendButton } from "@/components/admin/resend-button";
import { StageStepper } from "@/components/orders/stage-stepper";
import { requireStaff } from "@/lib/admin/staff";
import { getAdminOrder } from "@/lib/orders/admin";
import { formatCentavos } from "@/lib/orders/email";
import { whatsAppLink } from "@/lib/orders/format";
import {
  STAGE_LABEL,
  canRefund,
  nextStage,
  sendsEmail,
  type EventKind,
} from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import { stripeTestMode } from "@/lib/stripe/server";

const KIND_LABEL: Record<EventKind, string> = {
  paid: "Pago",
  advance: "Avance",
  undo: "Deshacer",
  refund: "Reembolso",
};

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const found = await getAdminOrder(id);
  if (!found) notFound();
  const { order, events } = found;
  const next = nextStage(order.stage);
  const lastRefund = [...events].reverse().find((e) => e.kind === "refund");
  const canUndo =
    order.stage === "refunded" ? Boolean(lastRefund?.fromStage) : order.stage !== "new";
  const wa = whatsAppLink(order.phone);
  const stripeUrl = order.stripePaymentIntentId
    ? `https://dashboard.stripe.com/${stripeTestMode() ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}`
    : null;

  return (
    <>
      <Link href={`/admin/pedidos?etapa=${order.stage}`} className="text-muted-foreground text-sm">
        ← Pedidos
      </Link>
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{orderLabel(order.number)}</h1>
        <StageStepper stage={order.stage} />
        <OrderActions
          orderId={order.id}
          stage={order.stage}
          next={next}
          canUndo={canUndo}
          canRefund={canRefund(order.stage)}
        />
      </header>

      <section className="space-y-1 rounded-2xl border p-4">
        <h2 className="font-semibold">Cliente</h2>
        <p>{order.name ?? "Sin nombre"}</p>
        {order.email ? (
          <p>
            <a href={`mailto:${order.email}`} className="underline">{order.email}</a>
          </p>
        ) : null}
        {order.phone ? (
          <p>
            {order.phone}
            {wa ? (
              <>
                {" · "}
                <a href={wa} target="_blank" rel="noreferrer" className="underline">WhatsApp</a>
              </>
            ) : null}
          </p>
        ) : null}
        <p className="text-muted-foreground text-sm">Recoger en tienda</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Productos</h2>
        <ul className="divide-y rounded-2xl border">
          {order.lines.map((line) => (
            <li key={line.position} className="flex flex-wrap justify-between gap-4 p-4">
              <div className="flex gap-3">
                {line.designFileId ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked route
                  <img
                    src={`/api/design-files/${line.designFileId}/thumbnail`}
                    alt=""
                    loading="lazy"
                    className="size-16 rounded-lg border object-contain"
                  />
                ) : null}
                <div>
                  <p className="font-medium">{line.title}</p>
                  <p className="text-muted-foreground text-sm">{line.details.join(" · ")}</p>
                  <p className="text-muted-foreground text-sm">
                    Cantidad: {line.quantity} · {formatCentavos(line.unitCentavos)} c/u
                  </p>
                  {line.designFileId ? (
                    <a href={`/api/design-files/${line.designFileId}`} className="text-sm underline">
                      Descargar diseño
                    </a>
                  ) : null}
                </div>
              </div>
              <p className="font-medium tabular-nums">
                {formatCentavos(line.unitCentavos * line.quantity)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-1 rounded-2xl border p-4">
        <h2 className="font-semibold">Pago</h2>
        <p className="text-xl font-semibold tabular-nums">{formatCentavos(order.totalCentavos)}</p>
        {order.paidAt ? (
          <p className="text-muted-foreground text-sm">Pagado el {dateFormat.format(order.paidAt)}</p>
        ) : null}
        {stripeUrl ? (
          <a href={stripeUrl} target="_blank" rel="noreferrer" className="text-sm underline">
            Ver en Stripe
          </a>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Historial</h2>
        <ul className="divide-y rounded-2xl border text-sm">
          <li className="flex flex-wrap items-center justify-between gap-2 p-3">
            <span>Correo a la tienda</span>
            {order.notifiedAt ? (
              <span className="text-muted-foreground">Enviado</span>
            ) : (
              <span className="flex items-center gap-2">
                <span className="text-destructive">No enviado</span>
                <ResendButton target={{ orderId: order.id }} />
              </span>
            )}
          </li>
          {events.map((event) => (
            <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span>
                <span className="font-medium">{STAGE_LABEL[event.stage]}</span>
                {" · "}
                {KIND_LABEL[event.kind]} · {event.byName ?? "Sistema"} ·{" "}
                <time dateTime={event.createdAt.toISOString()}>{dateFormat.format(event.createdAt)}</time>
              </span>
              {!sendsEmail(event.kind) ? (
                <span className="text-muted-foreground">Sin correo</span>
              ) : event.emailSentAt ? (
                <span className="text-muted-foreground">Correo enviado</span>
              ) : (
                <span className="flex items-center gap-2">
                  <span className="text-destructive" title={event.emailError ?? undefined}>
                    No enviado{event.emailError ? ` · ${event.emailError}` : ""}
                  </span>
                  <ResendButton target={{ eventId: event.id }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
```

- [ ] **Step 6: Staff link in `src/components/site/user-menu.tsx`**

Import `ClipboardListIcon` from `lucide-react` and `isStaffRole` from
`@/lib/design-files/access`. After the "Mi cuenta" item add:

```tsx
        {isStaffRole((session.user as { role?: unknown }).role) ? (
          <DropdownMenuItem render={<Link href="/admin/pedidos" />}>
            <ClipboardListIcon />
            Pedidos (admin)
          </DropdownMenuItem>
        ) : null}
```

(`access.ts` is pure and safe in client components.)

- [ ] **Step 7: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format && pnpm format:check && pnpm build`
Expected: PASS. `pnpm format` may reformat the files above; that is fine.

- [ ] **Step 8: Commit**

```bash
git add src/app/admin src/components/orders/stage-stepper.tsx src/components/admin src/components/site/user-menu.tsx
git commit -m "Add the staff order list and order page"
```

---

### Task 8: Customer order page shows the stage

**Files:**
- Modify: `src/app/pedido/[id]/page.tsx`

**Interfaces:**
- Consumes: `StageStepper`, `OrderRecord.stage`, `Stage`.

- [ ] **Step 1: Edit the page**

Add `import { StageStepper } from "@/components/orders/stage-stepper";` and
`import type { Stage } from "@/lib/orders/stages";`. Add:

```ts
const STAGE_TEXT: Record<Stage, string> = {
  new: "Pago recibido. Te avisaremos cuando tu pedido entre a producción.",
  in_production: "Tu pedido está en producción.",
  ready: "Tu pedido está listo. Te contactaremos para coordinar la entrega.",
  delivered: "Tu pedido fue entregado. ¡Gracias por tu compra!",
  refunded: "Este pedido fue reembolsado.",
};
```

Replace the status paragraph's content with
`{order.status === "paid" ? STAGE_TEXT[order.stage] : STATUS_TEXT[order.status]}`
(keep `role="status"` and `data-testid="order-status"`), and right after it
render `{order.status === "paid" && order.stage !== "refunded" ? <StageStepper stage={order.stage} /> : null}`.
Change `STATUS_TEXT.paid` to `"Pago recibido."` (it is no longer shown for
paid orders but keeps the record complete). Keep the heading "¡Gracias!
Pedido …" for every status except canceled, and use `Pedido EY-…` (no
thanks) for refunded too.

- [ ] **Step 2: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add "src/app/pedido/[id]/page.tsx"
git commit -m "Show the order's stage to the customer"
```

---

### Task 9: End-to-end tests and docs

**Files:**
- Create: `e2e/fixtures/db.ts`, `e2e/admin.spec.ts`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: `/admin/pedidos`, `/admin/pedidos/[id]`, `/pedido/[id]`,
  `data-testid="stage-stepper"`, `data-testid="order-status"`.

- [ ] **Step 1: `e2e/fixtures/db.ts`**

Creates users with a real Better Auth session cookie (signed exactly like
`better-call`'s `signCookieValue`: `encodeURIComponent(token + "." + base64(HMAC-SHA256(token, BETTER_AUTH_SECRET)))`,
cookie name `better-auth.session_token` on http://localhost), and seeds a
paid guest order. Verify the signing format against
`node_modules/.pnpm/better-call@*/node_modules/better-call/dist/crypto.mjs`
before relying on it.

```ts
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import type { BrowserContext } from "@playwright/test";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI has no .env.local; DB-backed specs skip.
}

export const hasDb = Boolean(
  process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET,
);

function sql() {
  return neon(process.env.DATABASE_URL!);
}

export async function signInAs(
  context: BrowserContext,
  role: "customer" | "staff",
): Promise<{ userId: string }> {
  const db = sql();
  const userId = randomUUID();
  const token = randomBytes(24).toString("base64url");
  await db`insert into "user" (id, name, email, role) values (${userId}, ${`E2E ${role}`}, ${`${userId}@example.com`}, ${role})`;
  await db`insert into session (id, token, user_id, expires_at, updated_at) values (${randomUUID()}, ${token}, ${userId}, now() + interval '1 hour', now())`;
  const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update(token)
    .digest("base64");
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: encodeURIComponent(`${token}.${signature}`),
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  return { userId };
}

/** A paid guest order with one line; the customer email is Resend's test inbox. */
export async function seedPaidOrder(): Promise<{
  orderId: string;
  number: number;
  guestId: string;
}> {
  const db = sql();
  const orderId = randomUUID();
  const guestId = randomUUID();
  const [row] = await db`
    insert into "order" (id, status, owner_guest_id, email, name, phone, total_centavos, paid_at, notified_at)
    values (${orderId}, 'paid', ${guestId}, 'delivered@resend.dev', 'Cliente E2E', '+528112345678', 61700, now(), now())
    returning number`;
  await db`
    insert into order_line (id, order_id, position, cart_line_id, kind, config, title, details, quantity, unit_centavos)
    values (${randomUUID()}, ${orderId}, 0, ${randomUUID()}, 'digital-label', '{}'::jsonb, 'Etiquetas personalizadas', '["Satín brillante"]'::jsonb, 1, 61700)`;
  return { orderId, number: row.number as number, guestId };
}

export async function cleanup(ids: { userIds: string[]; orderIds: string[] }) {
  const db = sql();
  for (const id of ids.orderIds) await db`delete from "order" where id = ${id}`;
  for (const id of ids.userIds) await db`delete from "user" where id = ${id}`;
}
```

- [ ] **Step 2: `e2e/admin.spec.ts`**

```ts
import { expect, test } from "@playwright/test";
import { cleanup, hasDb, seedPaidOrder, signInAs } from "./fixtures/db";

test("the admin panel is not found for guests", async ({ page }) => {
  const list = await page.goto("/admin/pedidos");
  expect(list?.status()).toBe(404);
  const detail = await page.goto(`/admin/pedidos/${crypto.randomUUID()}`);
  expect(detail?.status()).toBe(404);
});

test.describe("with the staging database", () => {
  test.skip(!!process.env.CI || !hasDb, "Needs DATABASE_URL and BETTER_AUTH_SECRET (local only).");

  const created = { userIds: [] as string[], orderIds: [] as string[] };
  test.afterAll(async () => cleanup(created));

  test("the admin panel is not found for customers", async ({ context, page }) => {
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    const response = await page.goto("/admin/pedidos");
    expect(response?.status()).toBe(404);
  });

  test("staff move an order forward and back, and the customer sees it", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos?q=EY-${seeded.number}`);
    await page.getByRole("link", { name: new RegExp(`EY-${seeded.number}`) }).click();
    await expect(page.getByRole("heading", { name: `EY-${seeded.number}` })).toBeVisible();

    await page.getByRole("button", { name: "Pasar a En producción" }).click();
    await expect(
      page.getByTestId("stage-stepper").locator('[aria-current="step"]'),
    ).toHaveText(/En producción/);

    const customer = await browser.newContext();
    await customer.addCookies([
      { name: "ey_guest", value: seeded.guestId, domain: "localhost", path: "/" },
    ]);
    const customerPage = await customer.newPage();
    await customerPage.goto(`/pedido/${seeded.orderId}`);
    await expect(customerPage.getByTestId("order-status")).toHaveText(
      "Tu pedido está en producción.",
    );
    await customer.close();

    await page.getByRole("button", { name: "Deshacer" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(
      page.getByTestId("stage-stepper").locator('[aria-current="step"]'),
    ).toHaveText(/Nuevo/);
  });
});
```

- [ ] **Step 3: Run e2e (the user's dev server is reused; do not start or stop it)**

Run: `pnpm test:e2e e2e/admin.spec.ts`
Expected: PASS. If no dev server is running on :3000, Playwright starts
one itself (`reuseExistingServer`), which is fine. If the staff test gets a
404, the cookie format is wrong: re-check it against `better-call`'s
`signCookieValue` and the cookie name Better Auth uses on http.

Then the whole e2e suite: `pnpm test:e2e` → PASS (checkout spec may need the
Blob/Stripe keys; it already skips in CI).

- [ ] **Step 4: Update `CLAUDE.md`**

In the checkout/orders section add a short "Admin panel" paragraph:
- `/admin/pedidos` (list by stage, search) and `/admin/pedidos/[id]`
  (detail, actions, history) for `role` staff/owner; everyone else gets 404.
  Give someone access with `pnpm auth:set-role <email> staff`.
- `order.stage` (`new → in_production → ready → delivered`, plus
  `refunded`) is separate from payment `status`; every change is one guarded
  SQL statement that also writes `order_event`.
- Customer emails per stage (and a confirmation after payment) go out after
  the change, best effort; failures are stored on the event and can be resent
  from the panel. With `onboarding@resend.dev` they only reach the Resend
  account's own address until a domain is verified.
- DB-level tests: `pnpm test:db` (local, against staging via `.env.local`;
  `*.db.test.ts`, excluded from `pnpm test` and CI).
- Deleting a user keeps their design files (owner set to null) so paid
  orders keep their artwork.

Also add `pnpm test:db` to the commands list and the new files to the file
map (`src/lib/orders/{stages,events,admin,admin-actions,customer-email,mail,on-paid}.ts`,
`src/lib/admin/staff.ts`, `src/app/admin/`).

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm test:db && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add e2e/fixtures/db.ts e2e/admin.spec.ts CLAUDE.md
git commit -m "Test the admin panel end to end and document it"
```

---

## Manual check (for the user, after Task 9)

1. `pnpm auth:set-role <your email> staff`, sign in again.
2. With `stripe listen` running, pay a test order with
   `4242 4242 4242 4242`. The confirmation email arrives (to your Resend
   address).
3. Header menu → "Pedidos (admin)" → the order is under Nuevos → advance it
   through every stage; each email arrives; `/pedido/<id>` shows the step.
4. Deshacer and Marcar reembolsado behave as described, without emails.
