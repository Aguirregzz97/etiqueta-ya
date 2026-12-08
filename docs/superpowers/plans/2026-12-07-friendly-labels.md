# Friendlier Labels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the two custom labels by what they're for ("Etiquetas para productos", "Etiquetas en hoja carta"), move them to new addresses with redirects, and explain them in plain language on the home page, both label pages and the Tienda, plus a FAQ.

**Architecture:** One pure module (`src/lib/label-kinds.ts`) holds every customer-facing word about the two labels; the menu, home, label pages and FAQ render from it. Routes move with `git mv`; `next.config.ts` redirects the old paths (query kept). The Tienda's two paths come from `src/lib/catalog/groups.ts`. New presentational components live in `src/components/site/`.

**Tech Stack:** Next.js 16 App Router (RSC), React 19, TypeScript 6, Tailwind 4, lucide-react icons, Vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-07-friendly-labels-design.md` (see its "Changes after review": the sheets also work in inkjet printers, so the "solo láser" copy below was replaced).

## Global Constraints

- Customer copy is Spanish (Mexico); code, identifiers and comments English.
- New names: "Etiquetas para productos" (kind `digital`) and "Etiquetas en hoja carta" (kind `laser`). New paths: `/etiquetas-para-productos`, `/etiquetas-en-hoja`.
- Old paths `/etiquetas-digitales`, `/etiquetas-laser` redirect permanently with the query kept; `/configurador` → `/etiquetas-para-productos`.
- Unchanged: item kinds `digital-label` / `laser-label`, settings keys `digital` / `laser`, `?categoria=laser|termica`, product slugs, prices, DB.
- Paid orders keep their frozen `order_line.title`.
- Admin panel and Ajustes keep a staff hint: "Etiquetas para productos (digital)", "Etiquetas en hoja carta (láser)".
- Sheets work only in laser printers: "Solo para impresora láser (tóner). No sirven en impresoras de tinta."
- FAQ times: "Listas en 3 días hábiles. Con envío, unos 2 días hábiles más (alrededor de 5 en total)." Fridge and freezer: yes for productos (BOPP con laminado).
- No new dependencies. `src/components/ui/` is vendored: don't edit it. The magenta `--cut` token only for cut lines.
- **Git:** this repo's workflow (`.claude/skills/shipping-changes/SKILL.md`) leaves everything uncommitted until the user approves a commit. Tasks end with "leave uncommitted", not a commit.
- Checks before done: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

## File Structure

- Create `src/lib/label-kinds.ts` — `LABEL_KINDS`, `labelKind(kind)`, FAQ items; pure data.
- Create `src/lib/label-kinds.test.ts`.
- Create `src/components/site/kind-step-art.tsx` — small SVG drawings for the steps (upload, big sheet, cutter, choose-per-sheet, letter sheet).
- Create `src/components/site/label-kind-intro.tsx` — the label page intro (title, promise, uses, 3 steps, cross link; compact mode).
- Create `src/components/site/kind-card.tsx` — a home hero card.
- Create `src/components/site/faq.tsx` — the FAQ list.
- Move `src/app/etiquetas-digitales/` → `src/app/etiquetas-para-productos/`, `src/app/etiquetas-laser/` → `src/app/etiquetas-en-hoja/`.
- Modify `next.config.ts`, `src/lib/site.ts`, `src/lib/site.test.ts`, `src/lib/cart/kinds/index.ts`, `src/lib/orders/reorder.ts` (+ test), cart kinds titles (+ tests), `src/components/laser/laser-designer.tsx`, `src/components/admin/settings/settings-form.tsx`, `src/components/admin/print-files.tsx`, `src/app/page.tsx`, `src/app/tienda/page.tsx`, `src/lib/catalog/groups.ts`, `src/lib/catalog/products.ts`, `src/components/catalog/product-page.tsx`, e2e specs, `CLAUDE.md`.

---

### Task 1: The single source of wording

**Files:**
- Create: `src/lib/label-kinds.ts`
- Test: `src/lib/label-kinds.test.ts`

**Interfaces:**
- Consumes: `LabelKind` from `src/lib/site.ts` (`"digital" | "laser"`).
- Produces:
  ```ts
  export interface LabelUse { label: string; icon: LucideIcon }
  export interface LabelStep { title: string; text: string; art: StepArt }
  export type StepArt = "upload" | "big-sheet" | "cutter" | "per-sheet" | "letter-sheet";
  export interface LabelKindInfo {
    kind: LabelKind; name: string; href: string; cta: string; tag: string;
    summary: string; promise: string; uses: LabelUse[]; how: string;
    steps: [LabelStep, LabelStep, LabelStep];
    /** The dashed link to the other kind. */
    other: { question: string; link: string };
    /** Staff hint after the name in admin and Ajustes. */
    staffHint: string;
  }
  export const LABEL_KINDS: readonly LabelKindInfo[]; // digital, then laser
  export function labelKind(kind: LabelKind): LabelKindInfo;
  export interface FaqItem { question: string; answer: string }
  export function faqItems(opts: { shippingMxn: number }): FaqItem[];
  ```

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/label-kinds.test.ts
import { describe, expect, it } from "vitest";
import { LABEL_KINDS, faqItems, labelKind } from "./label-kinds";

describe("LABEL_KINDS", () => {
  it("describes productos then hoja carta, at their new addresses", () => {
    expect(LABEL_KINDS.map((k) => [k.kind, k.name, k.href])).toEqual([
      ["digital", "Etiquetas para productos", "/etiquetas-para-productos"],
      ["laser", "Etiquetas en hoja carta", "/etiquetas-en-hoja"],
    ]);
  });

  it("gives each kind uses, three steps and a link to the other", () => {
    for (const k of LABEL_KINDS) {
      expect(k.uses.length).toBeGreaterThanOrEqual(5);
      expect(k.steps).toHaveLength(3);
      expect(k.other.link).toBe(
        LABEL_KINDS.find((o) => o.kind !== k.kind)!.href,
      );
    }
  });

  it("finds a kind by id", () => {
    expect(labelKind("laser").name).toBe("Etiquetas en hoja carta");
  });
});

describe("faqItems", () => {
  it("answers the six questions, with the shipping price and times", () => {
    const items = faqItems({ shippingMxn: 150 });
    expect(items).toHaveLength(6);
    const text = items.map((i) => i.answer).join(" ");
    expect(text).toContain("$150");
    expect(text).toContain("3 días hábiles");
    expect(text).toContain("congelador");
    expect(text).toContain("No sirven en impresoras de tinta");
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm vitest run src/lib/label-kinds.test.ts`
Expected: FAIL, cannot find module `./label-kinds`.

- [ ] **Step 3: Implement**

```ts
// src/lib/label-kinds.ts
// Every customer-facing word about the two custom labels, named by what
// they're for. The menu, home, both label pages and the FAQ read from here.
import {
  BarcodeIcon,
  CookingPotIcon,
  FlameIcon,
  FolderOpenIcon,
  GiftIcon,
  MailIcon,
  QrCodeIcon,
  SnowflakeIcon,
  SoupIcon,
  SparklesIcon,
  TagIcon,
  WineIcon,
  type LucideIcon,
} from "lucide-react";
import type { LabelKind } from "./site";

export type StepArt =
  | "upload"
  | "big-sheet"
  | "cutter"
  | "per-sheet"
  | "letter-sheet";

export interface LabelUse {
  label: string;
  icon: LucideIcon;
}

export interface LabelStep {
  title: string;
  text: string;
  art: StepArt;
}

export interface LabelKindInfo {
  kind: LabelKind;
  name: string;
  href: string;
  cta: string;
  tag: string;
  /** One line on the home card and in the menu. */
  summary: string;
  /** One sentence under the page title. */
  promise: string;
  uses: LabelUse[];
  /** How it's made, in one line. */
  how: string;
  steps: [LabelStep, LabelStep, LabelStep];
  /** The dashed link to the other kind. */
  other: { question: string; link: string };
  /** Staff hint after the name in admin and Ajustes. */
  staffHint: string;
}

const UPLOAD: LabelStep = {
  title: "Sube tu diseño",
  text: "De Canva, Illustrator o una foto.",
  art: "upload",
};

export const LABEL_KINDS: readonly LabelKindInfo[] = [
  {
    kind: "digital",
    name: "Etiquetas para productos",
    href: "/etiquetas-para-productos",
    cta: "Crear etiqueta para producto",
    tag: "Resiste agua, refri y congelador",
    summary:
      "Para lo que vendes: en la forma y tamaño exactos de tu frasco o botella.",
    promise:
      "Resisten agua, refrigerador, congelador y aceite, en la forma y tamaño exactos de tu producto.",
    uses: [
      { label: "Salsas", icon: SoupIcon },
      { label: "Alimentos", icon: CookingPotIcon },
      { label: "Refri y congelador", icon: SnowflakeIcon },
      { label: "Cosméticos", icon: SparklesIcon },
      { label: "Velas", icon: FlameIcon },
      { label: "Botellas y frascos", icon: WineIcon },
    ],
    how: "Se imprimen en una hoja grande y una cortadora recorta cada una a tu forma.",
    steps: [
      UPLOAD,
      {
        title: "Lo imprimimos en hoja grande",
        text: "Muchas etiquetas por hoja, a todo color.",
        art: "big-sheet",
      },
      {
        title: "Una cortadora las recorta",
        text: "A tu forma exacta, listas para despegar.",
        art: "cutter",
      },
    ],
    other: {
      question: "¿Son para códigos de barras, regalos u oficina?",
      link: "/etiquetas-en-hoja",
    },
    staffHint: "digital",
  },
  {
    kind: "laser",
    name: "Etiquetas en hoja carta",
    href: "/etiquetas-en-hoja",
    cta: "Crear etiqueta en hoja",
    tag: "La más económica",
    summary:
      "Para el día a día: la misma hoja que usa la impresora de tu casa u oficina.",
    promise:
      "La más económica: hojas tamaño carta ya precortadas, como las que usa la impresora de tu oficina.",
    uses: [
      { label: "Códigos de barras", icon: BarcodeIcon },
      { label: "QR", icon: QrCodeIcon },
      { label: "Regalos “De: / Para:”", icon: GiftIcon },
      { label: "Oficina y archivo", icon: FolderOpenIcon },
      { label: "Precios", icon: TagIcon },
      { label: "Sobres", icon: MailIcon },
    ],
    how: "Hojas tamaño carta ya precortadas, impresas en una impresora láser como la de tu oficina.",
    steps: [
      UPLOAD,
      {
        title: "Elige cuántas por hoja",
        text: "De 1 a 84 etiquetas por hoja.",
        art: "per-sheet",
      },
      {
        title: "Las imprimimos en hoja carta",
        text: "A color o en blanco y negro.",
        art: "letter-sheet",
      },
    ],
    other: {
      question: "¿Va en un producto que vendes, o al refri?",
      link: "/etiquetas-para-productos",
    },
    staffHint: "láser",
  },
];

export function labelKind(kind: LabelKind): LabelKindInfo {
  return LABEL_KINDS.find((k) => k.kind === kind)!;
}

export interface FaqItem {
  question: string;
  answer: string;
}

/** The home page's questions; the shipping price comes from Ajustes → Envío. */
export function faqItems({ shippingMxn }: { shippingMxn: number }): FaqItem[] {
  const [productos, hoja] = LABEL_KINDS;
  return [
    {
      question: "¿Cuál etiqueta necesito?",
      answer: `Si va en algo que vendes, o se moja o va al refri: ${productos.name}. Si es para códigos de barras, QR, regalos, la oficina o precios: ${hoja.name}, la más económica.`,
    },
    {
      question: "¿Sirven para el refrigerador o el congelador?",
      answer: `Sí: las ${productos.name.toLowerCase()} en BOPP con laminado aguantan refrigerador y congelador. Las ${hoja.name.toLowerCase()} son de papel, para interiores.`,
    },
    {
      question: "¿Puedo imprimirlas yo?",
      answer:
        "Sí. En la Tienda hay hojas de etiquetas para tu impresora láser (tóner). No sirven en impresoras de tinta. También hay una impresora de etiquetas con sus rollos.",
    },
    {
      question: "¿Qué archivo subo?",
      answer:
        "PDF, PNG, JPG, SVG o AI. Si lo hiciste en Canva, Illustrator o CorelDRAW, expórtalo en PDF.",
    },
    {
      question: "¿Cuánto tardan?",
      answer:
        "Listas en 3 días hábiles. Con envío, unos 2 días hábiles más (alrededor de 5 en total).",
    },
    {
      question: "¿Hacen envíos?",
      answer: `Sí, a todo México por $${shippingMxn.toLocaleString("es-MX")}. También puedes recogerlas gratis en Monterrey.`,
    },
  ];
}
```

- [ ] **Step 4: Run the test**

Run: `pnpm vitest run src/lib/label-kinds.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Leave uncommitted.**

---

### Task 2: New addresses, redirects and the menu

**Files:**
- Move: `src/app/etiquetas-digitales/page.tsx` → `src/app/etiquetas-para-productos/page.tsx`; `src/app/etiquetas-laser/page.tsx` → `src/app/etiquetas-en-hoja/page.tsx`
- Modify: `next.config.ts`, `src/lib/site.ts`, `src/lib/site.test.ts`, `src/lib/cart/kinds/index.ts:27-30`, `src/lib/orders/reorder.ts:22,40`, `src/lib/orders/reorder.test.ts`
- Modify: e2e specs that `goto` or match the old paths (list below)

**Interfaces:**
- Consumes: `LABEL_KINDS`, `labelKind` (Task 1).
- Produces: `NAV_LINKS` entries `{ href, label, description, kind }` built from `LABEL_KINDS`; `KIND_EDIT_PATH` with the new paths.

- [ ] **Step 1: Update the unit tests first**

In `src/lib/site.test.ts` replace the expectations:

```ts
expect(NAV_LINKS.map((l) => [l.label, l.href])).toEqual([
  ["Etiquetas para productos", "/etiquetas-para-productos"],
  ["Etiquetas en hoja carta", "/etiquetas-en-hoja"],
  ["Tienda", "/tienda"],
]);
```
and
```ts
expect(CREATE_LABEL_OPTIONS.map((o) => [o.kind, o.href])).toEqual([
  ["digital", "/etiquetas-para-productos"],
  ["laser", "/etiquetas-en-hoja"],
]);
```

In `src/lib/orders/reorder.test.ts` replace `/etiquetas-digitales?` with `/etiquetas-para-productos?` and `/etiquetas-laser?` with `/etiquetas-en-hoja?`. Add to `src/lib/label-kinds.test.ts`:

```ts
import { KIND_EDIT_PATH } from "./cart/kinds";
it("edits each kind's cart lines on its page", () => {
  expect(KIND_EDIT_PATH["digital-label"]).toBe(labelKind("digital").href);
  expect(KIND_EDIT_PATH["laser-label"]).toBe(labelKind("laser").href);
});
```

- [ ] **Step 2: Run to see them fail**

Run: `pnpm vitest run src/lib/site.test.ts src/lib/orders/reorder.test.ts src/lib/label-kinds.test.ts`
Expected: FAIL on the old labels/paths.

- [ ] **Step 3: Implement**

```bash
git mv src/app/etiquetas-digitales src/app/etiquetas-para-productos
git mv src/app/etiquetas-laser src/app/etiquetas-en-hoja
```

`src/lib/site.ts` — import `LABEL_KINDS` and build the two label links from it (keep `NavLink`, `LabelKind`, `CreateOption`, `CREATE_LABEL_OPTIONS`, `CONTACT` as they are). Because `label-kinds.ts` imports the `LabelKind` *type* from `site.ts` (type-only, no runtime cycle):

```ts
import { LABEL_KINDS } from "./label-kinds";

export const NAV_LINKS: readonly NavLink[] = [
  ...LABEL_KINDS.map((k) => ({
    href: k.href,
    label: k.name,
    description: k.summary,
    kind: k.kind,
  })),
  {
    href: "/tienda",
    label: "Tienda",
    description: "Hojas, impresoras de etiquetas, rollos y DinLabel.",
  },
];
```

`src/lib/cart/kinds/index.ts`:

```ts
export const KIND_EDIT_PATH: Partial<Record<ItemKind, string>> = {
  "digital-label": "/etiquetas-para-productos",
  "laser-label": "/etiquetas-en-hoja",
};
```

`src/lib/orders/reorder.ts`: line 22 → `` return `/etiquetas-para-productos?${params}`; ``, line 40 → `` return `/etiquetas-en-hoja?${params}`; ``.

`next.config.ts` redirects (Next keeps the query string on redirects by default):

```ts
async redirects() {
  return [
    { source: "/configurador", destination: "/etiquetas-para-productos", permanent: true },
    { source: "/etiquetas-digitales", destination: "/etiquetas-para-productos", permanent: true },
    { source: "/etiquetas-laser", destination: "/etiquetas-en-hoja", permanent: true },
  ];
},
```

Rename the page functions: `EtiquetasDigitalesPage` → `EtiquetasParaProductosPage`, `EtiquetasLaserPage` → `EtiquetasEnHojaPage`, and set metadata titles to `"Etiquetas para productos · EtiquetaYa"` / `"Etiquetas en hoja carta · EtiquetaYa"` with descriptions from each kind's `promise`.

e2e path updates (search-and-replace, then fix the name assertions in Task 3/5):

```bash
grep -rl "/etiquetas-digitales" e2e | xargs sed -i 's#/etiquetas-digitales#/etiquetas-para-productos#g'
grep -rl "/etiquetas-laser" e2e | xargs sed -i 's#/etiquetas-laser#/etiquetas-en-hoja#g'
```

Then in `e2e/site.spec.ts` the first test (it checks `/configurador`'s redirect) expects `/\/etiquetas-para-productos$/`. Add a redirect test to `e2e/site.spec.ts`:

```ts
test("the old label addresses redirect with their query", async ({ page }) => {
  await page.goto("/etiquetas-digitales?editar=abc");
  await expect(page).toHaveURL(/\/etiquetas-para-productos\?editar=abc$/);
  await page.goto("/etiquetas-laser?pedido=x&linea=0");
  await expect(page).toHaveURL(/\/etiquetas-en-hoja\?pedido=x&linea=0$/);
});
```

- [ ] **Step 4: Run unit tests and type-check**

Run: `pnpm vitest run src/lib && npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Leave uncommitted.**

---

### Task 3: New names in the cart, orders, admin and Ajustes

**Files:**
- Modify: `src/lib/cart/kinds/digital-label.ts:147`, `src/lib/cart/kinds/laser-label.ts:49,85`, their tests (`kinds.test.ts`, `laser-label.test.ts`, `ops.test.ts` if it asserts titles)
- Modify: `src/components/admin/settings/settings-form.tsx:187,196`, `src/components/admin/print-files.tsx:200`
- Modify: e2e `e2e/laser.spec.ts:62`, `e2e/site.spec.ts:76` (page heading), any `"Etiquetas láser personalizadas"` / `"Etiquetas digitales personalizadas"` expectation on *new* cart lines

**Interfaces:**
- Consumes: `labelKind()` (Task 1).
- Produces: cart line titles `"Etiquetas para productos"` and `"Etiquetas en hoja carta"`.

- [ ] **Step 1: Update tests to the new titles**

`grep -rn "Etiquetas digitales personalizadas\|Etiquetas láser personalizadas" src e2e` and change expectations on lines that come from `describe()` (new cart lines) to `labelKind("digital").name` / `labelKind("laser").name` (unit) or the literal new names (e2e). Leave seeded *order* rows (`e2e/admin.spec.ts:370`, `e2e/account-orders.spec.ts:111`) as they are: they are frozen titles of paid orders.

- [ ] **Step 2: Run to see failures**

Run: `pnpm vitest run src/lib/cart`
Expected: FAIL on titles.

- [ ] **Step 3: Implement**

`digital-label.ts`: `title: labelKind("digital").name,` (import `labelKind` from `@/lib/label-kinds`). `laser-label.ts` both places: `title: labelKind("laser").name,`.

`settings-form.tsx` tab labels:

```tsx
<span className="hidden sm:inline">
  {labelKind("digital").name} ({labelKind("digital").staffHint})
</span>
…
<span className="hidden sm:inline">
  {labelKind("laser").name} ({labelKind("laser").staffHint})
</span>
```

If the tab strip overflows at `sm`, shorten to `"Para productos (digital)"` / `"En hoja carta (láser)"` and keep those literals instead.

`print-files.tsx:200`: `Ajustes → Etiqueta digital.` → `Ajustes → Para productos (digital).` (match the tab text actually chosen).

- [ ] **Step 4: Run tests**

Run: `pnpm vitest run src/lib && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Leave uncommitted.**

---

### Task 4: Step drawings and the label page intro

**Files:**
- Create: `src/components/site/kind-step-art.tsx`, `src/components/site/label-kind-intro.tsx`
- Modify: `src/app/etiquetas-para-productos/page.tsx` (the `intro` prop), `src/components/laser/laser-designer.tsx:365-370` (its `PageIntro`)
- Test: `e2e/site.spec.ts` (new test)

**Interfaces:**
- Consumes: `labelKind`, `StepArt` (Task 1).
- Produces:
  ```tsx
  export function KindStepArt({ art, className }: { art: StepArt; className?: string }): JSX.Element
  export function LabelKindIntro({ kind, compact, className }: { kind: LabelKind; compact?: boolean; className?: string }): JSX.Element
  ```

- [ ] **Step 1: Write the e2e test**

```ts
// e2e/site.spec.ts
test("each label page says what it's for and links to the other", async ({ page }) => {
  await page.goto("/etiquetas-para-productos");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Etiquetas para productos" })).toBeVisible();
  await expect(main.getByText("Refri y congelador")).toBeVisible();
  await expect(main.getByText("Una cortadora las recorta")).toBeVisible();
  await main.getByRole("link", { name: /Mira las etiquetas en hoja carta/ }).click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja$/);
  await expect(page.getByRole("heading", { level: 1, name: "Etiquetas en hoja carta" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Compra hojas en blanco/ })).toHaveAttribute("href", "/hojas-laser");
});

test("editing a line shows the short intro", async ({ page }) => {
  await page.goto("/etiquetas-para-productos?editar=does-not-exist");
  await expect(page.getByRole("heading", { level: 1, name: "Etiquetas para productos" })).toBeVisible();
  await expect(page.getByText("Una cortadora las recorta")).toHaveCount(0);
});
```

- [ ] **Step 2: Run to see it fail**

Run: `pnpm exec playwright test e2e/site.spec.ts -g "label page|short intro"`
Expected: FAIL (old headings).

- [ ] **Step 3: Implement the drawings**

```tsx
// src/components/site/kind-step-art.tsx
import type { StepArt } from "@/lib/label-kinds";
import { cn } from "@/lib/utils";

/** Small line drawings for "how it's made"; same stroke style as the site art. */
export function KindStepArt({ art, className }: { art: StepArt; className?: string }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg viewBox="0 0 64 40" aria-hidden className={cn("text-brand-ink h-10 w-16", className)}>
      {art === "upload" ? (
        <>
          <rect x="18" y="6" width="28" height="28" rx="3" className="fill-brand/10" {...common} />
          <path d="M32 26V14M27 19l5-5 5 5" {...common} />
        </>
      ) : art === "big-sheet" ? (
        <>
          <rect x="20" y="3" width="24" height="34" rx="1.5" className="fill-background" {...common} />
          {[0, 1, 2, 3].map((r) =>
            [0, 1].map((c) => (
              <rect key={`${r}${c}`} x={23 + c * 10} y={6 + r * 7.5} width="8" height="6" rx="2" className="fill-brand/25" stroke="none" />
            )),
          )}
        </>
      ) : art === "cutter" ? (
        <>
          <rect x="14" y="8" width="36" height="24" rx="6" className="fill-brand/10" {...common} strokeDasharray="3 2.5" />
          <path d="M44 4l-6 6M38 4l6 6" {...common} />
        </>
      ) : art === "per-sheet" ? (
        <>
          <rect x="20" y="3" width="24" height="34" rx="1.5" className="fill-background" {...common} />
          {[0, 1, 2, 3, 4, 5].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`${r}${c}`} x={22.5 + c * 6.6} y={5.5 + r * 5.2} width="5.6" height="4.2" rx="0.8" className="fill-brand/25" stroke="none" />
            )),
          )}
        </>
      ) : (
        <>
          <rect x="12" y="16" width="40" height="16" rx="3" className="fill-brand/10" {...common} />
          <rect x="20" y="4" width="24" height="16" rx="1" className="fill-background" {...common} />
          <rect x="20" y="26" width="24" height="10" rx="1" className="fill-background" {...common} />
        </>
      )}
    </svg>
  );
}
```

The cutter's dashed outline uses `currentColor` (brand ink), not the magenta `--cut` token.

- [ ] **Step 4: Implement the intro**

```tsx
// src/components/site/label-kind-intro.tsx
import { ArrowRightIcon, MapPinIcon } from "lucide-react";
import Link from "next/link";
import { KindStepArt } from "@/components/site/kind-step-art";
import { labelKind } from "@/lib/label-kinds";
import type { LabelKind } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The top of a label page: name, promise, uses, how it's made in three
 * steps and a link to the other kind. `compact` (editing or reordering a
 * line) keeps the title and one "how" line.
 */
export function LabelKindIntro({ kind, compact = false, className }: { kind: LabelKind; compact?: boolean; className?: string }) {
  const k = labelKind(kind);
  return (
    <header className={cn("space-y-4", className)}>
      <div className="space-y-2">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">{k.name}</h1>
        <p className="text-muted-foreground max-w-2xl text-lg text-pretty">{compact ? k.how : k.promise}</p>
      </div>
      {compact ? null : (
        <>
          <ul className="flex flex-wrap gap-1.5" aria-label="Ideal para">
            {k.uses.map(({ label, icon: Icon }) => (
              <li key={label} className="bg-card inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm">
                <Icon className="text-brand-ink size-3.5" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <ol className="grid gap-2 sm:grid-cols-3">
            {k.steps.map((step, i) => (
              <li key={step.title} className="bg-card rounded-xl border p-3 text-sm">
                <KindStepArt art={step.art} />
                <p className="mt-1 font-medium">
                  <span className="bg-brand text-background mr-1.5 inline-grid size-5 place-items-center rounded-full text-xs">{i + 1}</span>
                  {step.title}
                </p>
                <p className="text-muted-foreground mt-0.5">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="text-muted-foreground rounded-xl border border-dashed px-3 py-2 text-sm">
            {k.other.question}{" "}
            <Link href={k.other.link} className="text-brand-ink inline-flex items-center gap-1 font-medium hover:underline">
              Mira las {labelKind(kind === "digital" ? "laser" : "digital").name.toLowerCase()}
              <ArrowRightIcon className="size-3.5" aria-hidden />
            </Link>
          </p>
          {kind === "laser" ? (
            <p className="text-muted-foreground text-sm">
              ¿Prefieres imprimirlas tú?{" "}
              <Link href="/hojas-laser" className="text-brand-ink font-medium hover:underline">Compra hojas en blanco →</Link>
            </p>
          ) : null}
        </>
      )}
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <MapPinIcon className="text-brand-ink size-4 shrink-0" aria-hidden />
        Impresas en Monterrey. Recoge aquí o te lo enviamos a todo México.
      </p>
    </header>
  );
}
```

- [ ] **Step 5: Use it on both pages**

`src/app/etiquetas-para-productos/page.tsx`: replace the `PageIntro` in `intro={…}` with `<LabelKindIntro kind="digital" compact={editSource !== undefined} />` and drop the `PageIntro` import.

`src/components/laser/laser-designer.tsx` (≈365): replace the `<PageIntro …/>` with `<LabelKindIntro className="lg:col-start-2" kind="laser" compact={sourceProp !== undefined} />` and swap the import.

- [ ] **Step 6: Run the e2e tests and type-check**

Run: `npx tsc --noEmit && pnpm exec playwright test e2e/site.spec.ts e2e/laser.spec.ts e2e/configurator.spec.ts`
Expected: PASS. Fix any old-heading assertions (`"Etiquetas láser personalizadas"` heading in `e2e/site.spec.ts:76`) to the new names.

- [ ] **Step 7: Leave uncommitted.**

---

### Task 5: Home page — two doors, the difference, FAQ

**Files:**
- Create: `src/components/site/kind-card.tsx`, `src/components/site/faq.tsx`
- Modify: `src/app/page.tsx`
- Test: `e2e/home.spec.ts`

**Interfaces:**
- Consumes: `LABEL_KINDS`, `faqItems` (Task 1), `KindStepArt` (Task 4), existing `CutSheet`, `SheetDiagram`, `laserFormats`, `settings.envio.flatMxn`, `settings.digital.minSheets`.
- Produces:
  ```tsx
  export function KindCard({ info, art, primary }: { info: LabelKindInfo; art: React.ReactNode; primary?: boolean }): JSX.Element
  export function Faq({ items }: { items: FaqItem[] }): JSX.Element
  ```

- [ ] **Step 1: Rewrite the home e2e test**

Replace the test `"the hero explains the two kinds of label"` in `e2e/home.spec.ts` with:

```ts
test("the hero asks what the label is for and leads to each kind", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "¿Para qué es tu etiqueta?" })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2, name: "Etiquetas para productos" })).toBeVisible();
  await expect(main.getByText("Refri y congelador").first()).toBeVisible();
  await expect(main.getByText("Códigos de barras").first()).toBeVisible();
  await main.getByRole("link", { name: "Crear etiqueta para producto" }).first().click();
  await expect(page).toHaveURL(/\/etiquetas-para-productos$/);
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Crear etiqueta en hoja" }).first().click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja$/);
});

test("the difference table and the FAQ answer the basics", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "¿Cuál es la diferencia?" })).toBeVisible();
  await expect(main.getByRole("cell", { name: "Sí, también congelador" })).toBeVisible();
  const faq = main.getByRole("region", { name: "Preguntas frecuentes" });
  await faq.getByText("¿Cuánto tardan?").click();
  await expect(faq.getByText(/Listas en 3 días hábiles/)).toBeVisible();
});
```

Also in `e2e/home.spec.ts:105` the Tienda strip link `/Para impresora térmica/` becomes `/Con una impresora de etiquetas/` (Task 6 renames the group).

- [ ] **Step 2: Run to see it fail**

Run: `pnpm exec playwright test e2e/home.spec.ts`
Expected: FAIL (old headline).

- [ ] **Step 3: Implement `KindCard`**

```tsx
// src/components/site/kind-card.tsx
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { LabelKindInfo } from "@/lib/label-kinds";
import { cn } from "@/lib/utils";

/** One door on the home hero: what it's for, how it's made, and the way in. */
export function KindCard({ info, art, primary = false }: { info: LabelKindInfo; art: React.ReactNode; primary?: boolean }) {
  return (
    <article className="bg-card flex flex-col gap-4 rounded-2xl border p-5 shadow-xs sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <span className="bg-brand/10 text-brand-ink inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold">{info.tag}</span>
          <h2 className="text-2xl font-semibold tracking-tight">{info.name}</h2>
          <p className="text-muted-foreground text-pretty">{info.summary}</p>
        </div>
        <div className="hidden w-24 shrink-0 sm:block">{art}</div>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label={`${info.name}: ideal para`}>
        {info.uses.map(({ label, icon: Icon }) => (
          <li key={label} className="bg-muted/50 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm">
            <Icon className="text-brand-ink size-3.5" aria-hidden />
            {label}
          </li>
        ))}
      </ul>
      <p className="bg-muted/60 rounded-xl px-3 py-2 text-sm text-pretty">{info.how}</p>
      <Link href={info.href} className={cn(buttonVariants({ size: "lg", variant: primary ? "default" : "outline" }), "mt-auto h-11 self-start px-5 text-base")}>
        {info.cta}
      </Link>
    </article>
  );
}
```

- [ ] **Step 4: Implement `Faq`**

```tsx
// src/components/site/faq.tsx
import { ChevronDownIcon } from "lucide-react";
import type { FaqItem } from "@/lib/label-kinds";

/** Native <details>: no script, keyboard and screen-reader friendly. */
export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <section aria-labelledby="faq-title" className="space-y-6">
      <h2 id="faq-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Preguntas frecuentes</h2>
      <div className="divide-y rounded-2xl border">
        {items.map((item) => (
          <details key={item.question} className="group px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
              {item.question}
              <ChevronDownIcon className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="text-muted-foreground mt-2 max-w-prose text-pretty">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
```

`aria-labelledby` on a `<section>` gives it the `region` role the e2e test looks for.

- [ ] **Step 5: Rewrite `src/app/page.tsx`**

- Remove `Kind`, `FACTS`, `digitalFacts`, `LASER` and the old hero/"Digital o láser" sections. Keep `STEPS` ("Cómo funciona"), `TRUST`, the Tienda strip and their markup.
- Hero:

```tsx
<section className={cn(section, "space-y-8 py-14 lg:py-20")}>
  <div className="max-w-3xl space-y-4">
    <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight text-balance [font-stretch:125%] sm:text-6xl">
      ¿Para qué es tu <span className="text-brand-ink">etiqueta</span>?
    </h1>
    <p className="text-muted-foreground max-w-xl text-lg text-pretty">
      Elige por lo que vas a etiquetar. Nosotros las imprimimos y te las enviamos.
    </p>
  </div>
  <div className="grid gap-5 md:grid-cols-2">
    <KindCard info={productos} primary art={<CutSheet className="w-full" />} />
    <KindCard info={hoja} art={<SheetDiagram format={laserFormats(settings.laser).find((f) => f.id === "30")!} />} />
  </div>
  <p className="text-muted-foreground flex items-center gap-2 text-sm">
    <MapPinIcon className="text-brand-ink size-4" aria-hidden />
    Impresas en Monterrey. Recoge aquí o te lo enviamos a todo México.
  </p>
</section>
```

  with `const [productos, hoja] = LABEL_KINDS;`.
- "¿Cuál es la diferencia?" section (muted band, replaces "Digital o láser"): for each kind a column with its name (h3) and its three steps (`KindStepArt` + title + text, same markup as the intro's `<ol>`), then one table:

```tsx
const DIFFERENCE: [string, string, string][] = [
  ["¿Aguanta agua y refri?", "Sí, también congelador", "No, para interiores"],
  ["Forma", "La que quieras", "Tamaños fijos"],
  ["Material", "Papel brillante o plástico (BOPP)", "Papel"],
  ["Precio", `Desde ${settings.digital.minSheets} hojas grandes`, "La más económica"],
];
```
rendered as `<table>` with `<thead>` (empty corner, productos name, hoja name), `<th scope="row">` for the first cell of each row, `<td>` for the others.
- Tienda strip intro text: "Hojas para tu impresora de casa u oficina, o una impresora de etiquetas con sus rollos."
- After "Cómo funciona" and the Tienda strip, before the trust line: `<div className={cn(section, "py-16")}><Faq items={faqItems({ shippingMxn: settings.envio.flatMxn })} /></div>`.
- Remove now-unused imports (`HeroArt` if unused).

- [ ] **Step 6: Run checks**

Run: `npx tsc --noEmit && pnpm lint && pnpm exec playwright test e2e/home.spec.ts`
Expected: PASS. Then look at `/` at 390 px and 1280 px (`pnpm dev`) — the two cards stack on phones and nothing scrolls sideways (the existing phone test covers it).

- [ ] **Step 7: Leave uncommitted.**

---

### Task 6: Tienda paths and plain product names

**Files:**
- Modify: `src/lib/catalog/groups.ts`, `src/app/tienda/page.tsx`, `src/lib/catalog/products.ts` (names, sheet tagline), `src/components/catalog/product-page.tsx` (warning slot), `src/lib/catalog/groups.test.ts`, `src/lib/catalog/products.test.ts` if it asserts names
- Test: `e2e/site.spec.ts:116-118`, `e2e/home.spec.ts:11-13,24` (product names), new Tienda test

**Interfaces:**
- Produces: `SHOP_GROUPS[i]` gains `hint: string` and `icon: "home-printer" | "label-printer"`; `Product` gains optional `warning?: string`.

- [ ] **Step 1: Tests first**

In `src/lib/catalog/groups.test.ts` add:

```ts
it("explains each printer in plain words", () => {
  expect(SHOP_GROUPS.map((g) => [g.id, g.title])).toEqual([
    ["laser", "Con tu impresora de casa u oficina"],
    ["termica", "Con una impresora de etiquetas"],
  ]);
  expect(SHOP_GROUPS[0].hint).toContain("No sirven en impresoras de tinta");
});
```

New e2e in `e2e/site.spec.ts`:

```ts
test("the Tienda explains which printer each product is for", async ({ page }) => {
  await page.goto("/tienda");
  await expect(page.getByRole("heading", { level: 1, name: "Imprime tus etiquetas tú mismo" })).toBeVisible();
  await expect(page.getByText("Solo para impresora láser (tóner). No sirven en impresoras de tinta.").first()).toBeVisible();
  await page.getByRole("link", { name: /Con una impresora de etiquetas/ }).first().click();
  await expect(page).toHaveURL(/categoria=termica/);
  await page.goto("/hojas-laser");
  await expect(page.getByText(/No sirven en impresoras de tinta/)).toBeVisible();
});
```

Update product-name expectations in `e2e/site.spec.ts` and `e2e/home.spec.ts`:
`"Rollos de etiquetas térmicas"` → `"Rollos para impresora de etiquetas"`, `"Ribbons para impresoras térmicas"` → `"Ribbons para impresora de etiquetas"`, `"Impresoras térmicas"` → `"Impresoras de etiquetas"`, `"Hojas de etiquetas láser"` → `"Hojas de etiquetas para impresora láser"`.

- [ ] **Step 2: Run to see failures**

Run: `pnpm vitest run src/lib/catalog && pnpm exec playwright test e2e/site.spec.ts -g Tienda`
Expected: FAIL.

- [ ] **Step 3: Implement**

`groups.ts`:

```ts
export const SHOP_GROUPS: {
  id: string;
  title: string;
  text: string;
  /** How to recognise the printer, or what it needs. */
  hint: string;
  slugs: ProductSlug[];
}[] = [
  {
    id: "laser",
    title: "Con tu impresora de casa u oficina",
    text: "Hojas tamaño carta de etiquetas, ya precortadas.",
    hint: "Solo para impresora láser (tóner). No sirven en impresoras de tinta.",
    slugs: ["hojas-laser", "software"],
  },
  {
    id: "termica",
    title: "Con una impresora de etiquetas",
    text: "Una impresora pequeña que imprime rollos de etiquetas, una tras otra. Ideal para envíos e inventario.",
    hint: "Usa rollos 4×6, 4×4, 4×2 o 4×1 in y una cinta (ribbon). No usa tinta ni tóner.",
    slugs: ["impresoras", "rollos-termicos", "ribbons", "software"],
  },
];
```

`products.ts`: rename `name`s as listed in Step 1; on `hojas-laser` add `warning: "Solo para impresora láser (tóner). No sirven en impresoras de tinta."` and set its tagline to "Hojas carta en blanco, ya precortadas, para imprimir tus etiquetas en tu impresora láser."; in `rollos-termicos`, `ribbons`, `impresoras` replace "térmica(s)" in taglines/descriptions with "impresora de etiquetas" wording where it's customer-facing (keep "térmica" once in each description in parentheses, e.g. "impresora de etiquetas (térmica)", for people searching that word). Add `warning?: string;` to `Product`.

`product-page.tsx` header, after the tagline paragraph:

```tsx
{product.warning ? (
  <p className="rise-in flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300" style={{ "--i": 3 } as CSSProperties}>
    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
    {product.warning}
  </p>
) : null}
```
(import `TriangleAlertIcon` from `lucide-react`).

`tienda/page.tsx`:
- `PageIntro` title "Imprime tus etiquetas tú mismo", text: a node is not accepted (`text: string`), so render below it: `<p className="text-muted-foreground -mt-4">¿Prefieres que nosotros las imprimamos? <Link href="/" className="text-brand-ink font-medium hover:underline">Crea tu etiqueta →</Link></p>` with `PageIntro text="Hojas, impresoras y rollos para imprimir tus propias etiquetas."`.
- Above the filter chips, a two-card grid, one `Link` per group to `/tienda?categoria=<id>` (`scroll={false}`), `aria-current` when active:

```tsx
<ul className="grid gap-4 md:grid-cols-2">
  {SHOP_GROUPS.map((g) => (
    <li key={g.id}>
      <Link href={`/tienda?categoria=${g.id}`} scroll={false} aria-current={active?.id === g.id ? "page" : undefined}
        className={cn("bg-card block h-full space-y-2 rounded-2xl border p-5 transition-colors hover:border-foreground/20", active?.id === g.id && "border-brand ring-brand/30 ring-2")}>
        {g.id === "laser" ? <PrinterIcon className="text-brand-ink size-6" aria-hidden /> : <ReceiptTextIcon className="text-brand-ink size-6" aria-hidden />}
        <span className="block text-lg font-semibold">{g.title}</span>
        <span className="text-muted-foreground block text-pretty">{g.text}</span>
        <span className="bg-muted/60 block rounded-lg px-3 py-2 text-sm">{g.hint}</span>
      </Link>
    </li>
  ))}
</ul>
```
  (`ReceiptTextIcon` and `TriangleAlertIcon` exist in the installed lucide-react).
- Keep the chips (Todo + the two groups) and the grid. Drop the `{active ? <p>{active.text}</p> : null}` line: the cards say it.
- Metadata description: "Hojas de etiquetas para tu impresora láser, impresoras de etiquetas, rollos, ribbons y DinLabel."

`src/lib/site.ts` Tienda description already set in Task 2.

- [ ] **Step 4: Run checks**

Run: `pnpm vitest run src/lib && npx tsc --noEmit && pnpm exec playwright test e2e/site.spec.ts e2e/home.spec.ts`
Expected: PASS.

- [ ] **Step 5: Leave uncommitted.**

---

### Task 7: Docs and the full suite

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Update CLAUDE.md**

- In "What this is", name the product lines "Etiquetas para productos (internally `digital`; `/etiquetas-para-productos`)" and "Etiquetas en hoja carta (internally `laser`; `/etiquetas-en-hoja`)".
- Replace every path `/etiquetas-digitales` → `/etiquetas-para-productos`, `/etiquetas-laser` → `/etiquetas-en-hoja` (`sed -i` on CLAUDE.md, then read the diff).
- Add under Cart or Conventions: "Customer-facing words about the two custom labels (names, uses, steps, FAQ) live in `src/lib/label-kinds.ts`; the old paths `/etiquetas-digitales` and `/etiquetas-laser` redirect there (`next.config.ts`, query kept)."
- Repo layout: replace the `etiquetas-digitales/` and `etiquetas-laser/` lines with the new folders; add `src/lib/label-kinds.ts`; describe `page.tsx` as "home: '¿Para qué es tu etiqueta?' two cards (KindCard), '¿Cuál es la diferencia?' steps and table, how it works, Tienda strip, FAQ, trust line"; Tienda as "two printer paths (SHOP_GROUPS with hint) and filters".

- [ ] **Step 2: Run everything**

```bash
pnpm test && pnpm lint && pnpm format:check && npx tsc --noEmit && pnpm build && pnpm test:e2e
```
Expected: all green. Fix stragglers with `grep -rn "Etiqueta digital\|Etiqueta láser\|Digital o láser\|etiquetas-digitales\|etiquetas-laser" src e2e` (only `next.config.ts` redirects and the redirect e2e test should still mention the old paths).

- [ ] **Step 3: Leave uncommitted** and hand over to the shipping workflow (user review → `/code-review` → commit/push on approval).
