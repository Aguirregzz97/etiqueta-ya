# Homepage, Navbar and Tienda Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make "D · Confianza" the real theme, replace the dropdown navbar with flat links and a "Crear etiqueta" button, rebuild the homepage around two clear label paths (digital vs. láser), and add a Tienda page with a ribbons placeholder product.

**Architecture:** Theme values move from the dev palette switcher into `globals.css` and the switcher is deleted. Navigation data stays in `src/lib/site.ts` (flat `NAV_LINKS`); the header, footer and homepage read it. Standalone products stay in the catalog (`src/lib/catalog/products.ts`); a shared `ShopCard` renders them on `/tienda` and the homepage.

**Tech Stack:** Next.js 16 App Router (server components), Tailwind v4 tokens in `globals.css`, shadcn/base-ui components (`Button`, `Badge`, `Sheet`), lucide icons, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-home-navbar-redesign-design.md`

## Global Constraints

- All user-facing copy is Spanish (es-MX) and must match the spec verbatim where the spec quotes it.
- Colors come only from theme tokens (`bg-primary`, `text-brand-ink`, `bg-brand/10`, …); no hard-coded hex/oklch in components.
- Keep the existing animation helpers (`rise-in`, `reveal`, `lift`, `lift-arrow`) and the `stagger` pattern (`style={{ "--i": n }}`).
- Phone width (~390 px) must not scroll horizontally; tables scroll inside their own container.
- Do not change pages other than: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/tienda/`, `src/app/ribbons/`, the header, footer, catalog, product art, and tests/docs named below.
- Do not invent ribbon specs or prices: price `null`, specs "Medidas y tipo por confirmar".
- Stage explicit paths only; never `git add -A`. Never print `.env.local`.
- Do not start/stop/restart the dev server on :3000 (the user runs it; Playwright reuses it).
- Before a task is done: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build` pass; tasks touching UI also run the e2e specs they affect.
- Commit messages end with `Co-Authored-By:` naming the model that actually wrote the commit.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/app/globals.css` | Confianza tokens for light and dark |
| `src/app/layout.tsx` | no ThemeLab |
| `src/components/dev/*` | deleted |
| `src/lib/catalog/products.ts` (+test) | ribbons product, `ribbon` art kind |
| `src/components/site/product-art.tsx`, `src/components/catalog/product-artwork.tsx` | ribbon drawing |
| `src/app/ribbons/page.tsx` | ribbons product page |
| `src/lib/site.ts` (+test) | flat `NAV_LINKS`, `CREATE_LABEL_HREF` |
| `src/components/site/site-header.tsx` | flat desktop nav + phone sheet + "Crear etiqueta" |
| `src/components/site/site-footer.tsx` | new columns |
| `src/components/catalog/shop-card.tsx` | product card for Tienda + homepage |
| `src/app/tienda/page.tsx` | Tienda page |
| `src/app/page.tsx` | new homepage |
| `e2e/site.spec.ts`, `e2e/home.spec.ts` | tests |
| `CLAUDE.md` | docs |

---

### Task 1: Confianza becomes the real theme

**Files:**
- Modify: `src/app/globals.css` (`:root` and `.dark` blocks)
- Modify: `src/app/layout.tsx`
- Delete: `src/components/dev/theme-lab.tsx`, `src/components/dev/theme-palettes.ts`
- Modify: `CLAUDE.md` (remove mentions of the palette switcher / theme lab)

**Interfaces:** Produces the token values every later task relies on (`--primary` is blue; `--brand`, `--brand-2`, `--brand-ink` are blue/sky).

- [ ] **Step 1: Replace the token values in `:root`** (keep every token not listed here, e.g. `--header-h`, `--destructive`, `--chart-*`, `--radius`, `--sidebar-*`, unchanged):

```css
  --brand: oklch(0.58 0.2 265);
  --brand-2: oklch(0.74 0.13 225);
  --brand-ink: oklch(0.48 0.2 265);
  --background: oklch(0.99 0.006 258);
  --foreground: oklch(0.2 0.024 258);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.2 0.024 258);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.2 0.024 258);
  --primary: oklch(0.5 0.2 265);
  --primary-foreground: oklch(0.99 0 0);
  --secondary: oklch(0.96 0.012 258);
  --secondary-foreground: oklch(0.24 0.024 258);
  --muted: oklch(0.96 0.012 258);
  --muted-foreground: oklch(0.52 0.024 258);
  --accent: oklch(0.95 0.018 258);
  --accent-foreground: oklch(0.24 0.024 258);
  --border: oklch(0.91 0.012 258);
  --input: oklch(0.91 0.012 258);
  --ring: oklch(0.6 0.16 265);
```

- [ ] **Step 2: Replace the token values in `.dark`** (same rule):

```css
  --brand: oklch(0.7 0.15 265);
  --brand-2: oklch(0.78 0.11 225);
  --brand-ink: oklch(0.78 0.12 265);
  --background: oklch(0.2 0.018 258);
  --foreground: oklch(0.96 0.006 258);
  --card: oklch(0.24 0.018 258);
  --card-foreground: oklch(0.96 0.006 258);
  --popover: oklch(0.25 0.018 258);
  --popover-foreground: oklch(0.96 0.006 258);
  --primary: oklch(0.66 0.17 265);
  --primary-foreground: oklch(0.99 0 0);
  --secondary: oklch(0.29 0.018 258);
  --secondary-foreground: oklch(0.96 0.006 258);
  --muted: oklch(0.29 0.018 258);
  --muted-foreground: oklch(0.72 0.018 258);
  --accent: oklch(0.31 0.024 258);
  --accent-foreground: oklch(0.96 0.006 258);
  --border: oklch(1 0 0 / 11%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.62 0.15 265);
```

- [ ] **Step 3: Remove the palette switcher.** In `src/app/layout.tsx` delete the `ThemeLab` import and the `{/* Palette switcher … */} {process.env.NODE_ENV === "development" || … ? <ThemeLab /> : null}` block. Delete `src/components/dev/theme-lab.tsx` and `src/components/dev/theme-palettes.ts` (`git rm`). Run `grep -rn "theme-lab\|theme-palettes\|data-palette\|ThemeLab" src e2e CLAUDE.md` and remove/update every remaining reference (CLAUDE.md: say the site uses the "D · Confianza" palette in `globals.css`; the emails mirror it as hex in `src/lib/orders/email-parts.ts`).

- [ ] **Step 4: Check for hard-coded orange.** `grep -rnE "orange|amber|#f9|oklch\\(0\\.7[0-9]? 0\\.1[5-9] (4|5|6)" src --include=*.tsx --include=*.ts --include=*.css` — any match in a component is replaced by the matching token (`text-brand-ink`, `bg-brand`, `fill-brand`, …). Status colors such as `emerald` (delivered) and `amber` warning toasts stay.

- [ ] **Step 5: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`
Expected: all pass.
Run: `pnpm test:e2e e2e/site.spec.ts e2e/auth.spec.ts` → PASS (nothing visual is asserted on colors).

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css src/app/layout.tsx CLAUDE.md
git rm -q src/components/dev/theme-lab.tsx src/components/dev/theme-palettes.ts
git commit -m "Make D · Confianza the site theme and remove the palette switcher"
```

---

### Task 2: Ribbons in the catalog

**Files:**
- Modify: `src/lib/catalog/products.ts`, `src/lib/catalog/products.test.ts`
- Modify: `src/components/site/product-art.tsx`, `src/components/catalog/product-artwork.tsx`
- Create: `src/app/ribbons/page.tsx`
- Modify: `e2e/site.spec.ts` (product list loop)

**Interfaces:**
- Produces: `PRODUCT_SLUGS = ["hojas-laser", "rollos-termicos", "ribbons", "impresoras", "software"]` (this order); `ProductArtKind = "sheet" | "roll" | "ribbon" | "printer" | "software"`; `ProductArt` accepts `kind: "printer" | "software" | "ribbon"`.

- [ ] **Step 1: Failing test.** In `products.test.ts`, change the first test to:

```ts
  it("has the five catalog products in order", () => {
    expect(PRODUCTS.map((p) => p.slug)).toEqual([
      "hojas-laser",
      "rollos-termicos",
      "ribbons",
      "impresoras",
      "software",
    ]);
  });
```

and add:

```ts
  it("lists ribbons as a placeholder until the owner sends details", () => {
    const ribbons = getProduct("ribbons");
    expect(ribbons.name).toBe("Ribbons para impresoras térmicas");
    expect(ribbons.art).toBe("ribbon");
    expect(ribbons.variants).toHaveLength(1);
    expect(ribbons.variants[0]).toMatchObject({
      id: "estandar",
      label: "Ribbon",
      priceMxn: null,
    });
    expect(ribbons.variants[0].specs).toContain("Medidas y tipo por confirmar");
  });
```

Run: `pnpm test src/lib/catalog/products.test.ts` → FAIL.

- [ ] **Step 2: Add the product.** In `products.ts`: add `"ribbons"` to `PRODUCT_SLUGS` after `"rollos-termicos"`; change `ProductArtKind` to `"sheet" | "roll" | "ribbon" | "printer" | "software"`; insert after the `rollos-termicos` entry of `PRODUCTS`:

```ts
  {
    slug: "ribbons",
    name: "Ribbons para impresoras térmicas",
    tagline:
      "Cinta de transferencia térmica para imprimir en rollos de etiquetas.",
    description:
      "El ribbon transfiere la tinta a la etiqueta en impresoras térmicas de transferencia. Pronto tendremos las medidas y tipos disponibles.",
    highlights: [
      "Para impresoras térmicas de transferencia",
      "Compatibles con nuestros rollos térmicos",
      "Medidas y tipos por confirmar",
    ],
    variants: [
      {
        id: "estandar",
        label: "Ribbon",
        specs: [
          "Ribbon de transferencia térmica",
          "Medidas y tipo por confirmar",
        ],
        sellingUnit: "Pieza",
        priceMxn: null,
      },
    ],
    variantParam: "variante",
    variantTitle: "Tipo",
    art: "ribbon",
  },
```

Any other test in `products.test.ts` that assumes four products (e.g. "starts with every price unknown") keeps working; adjust only exact-count assertions.

- [ ] **Step 3: Ribbon drawing.** In `product-art.tsx` change the prop type to `kind: "printer" | "software" | "ribbon"` and add, before the printer branch:

```tsx
  if (kind === "ribbon") {
    return (
      <svg
        viewBox="0 0 240 200"
        role="img"
        aria-label="Ribbon de transferencia térmica"
        className={cn("h-auto w-full max-w-xs", className)}
      >
        {/* Two spools joined by the ink ribbon. */}
        <rect
          x={40}
          y={92}
          width={160}
          height={16}
          rx={3}
          className="fill-foreground/80"
        />
        {[60, 180].map((cx) => (
          <g key={cx}>
            <circle
              cx={cx}
              cy={100}
              r={42}
              className="fill-card stroke-border"
              strokeWidth={2}
            />
            <circle cx={cx} cy={100} r={30} className="fill-foreground/80" />
            <circle
              cx={cx}
              cy={100}
              r={12}
              className="fill-brand/20 stroke-brand"
              strokeWidth={2}
            />
          </g>
        ))}
      </svg>
    );
  }
```

In `product-artwork.tsx` replace the final `return` with:

```tsx
  return (
    <ProductArt
      kind={
        product.art === "software"
          ? "software"
          : product.art === "ribbon"
            ? "ribbon"
            : "printer"
      }
      className={className}
    />
  );
```

- [ ] **Step 4: Page.** Create `src/app/ribbons/page.tsx`:

```tsx
import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("ribbons");

export default function RibbonsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="ribbons" searchParams={searchParams} />;
}
```

- [ ] **Step 5: e2e list.** In `e2e/site.spec.ts`, add `["/ribbons", "Ribbons para impresoras térmicas"],` to the `for (const [path, name] of [...])` product list (after rollos-termicos).

- [ ] **Step 6: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`, then `pnpm test:e2e e2e/site.spec.ts` → PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/catalog/products.ts src/lib/catalog/products.test.ts src/components/site/product-art.tsx src/components/catalog/product-artwork.tsx src/app/ribbons/page.tsx e2e/site.spec.ts
git commit -m "Add ribbons to the catalog as a placeholder product"
```

---

### Task 3: Flat navbar and new footer

**Files:**
- Modify: `src/lib/site.ts`; Create: `src/lib/site.test.ts`
- Modify: `src/components/site/site-header.tsx`, `src/components/site/site-footer.tsx`
- Modify: `e2e/site.spec.ts` (menu tests)

**Interfaces:**
- Consumes: `PRODUCTS` (Task 2 order).
- Produces (`src/lib/site.ts`):
  ```ts
  export interface NavLink { href: string; label: string; description: string; tag?: string }
  export const NAV_LINKS: readonly NavLink[];
  export const CREATE_LABEL_HREF = "/etiquetas-digitales";
  export const CONTACT // unchanged
  ```
  `NAV_GROUPS` and `NavGroup` are removed.

- [ ] **Step 1: Failing unit test** `src/lib/site.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { CREATE_LABEL_HREF, NAV_LINKS } from "./site";

describe("NAV_LINKS", () => {
  it("is the three flat top-level links, in order", () => {
    expect(NAV_LINKS.map((l) => [l.label, l.href])).toEqual([
      ["Etiqueta digital", "/etiquetas-digitales"],
      ["Etiqueta láser", "/etiquetas-laser"],
      ["Tienda", "/tienda"],
    ]);
    expect(new Set(NAV_LINKS.map((l) => l.href)).size).toBe(NAV_LINKS.length);
  });

  it("marks láser as coming soon and sends Crear etiqueta to the designer", () => {
    expect(NAV_LINKS[1].tag).toBe("Pronto");
    expect(CREATE_LABEL_HREF).toBe("/etiquetas-digitales");
  });
});
```

Run: `pnpm test src/lib/site.test.ts` → FAIL.

- [ ] **Step 2: Replace the nav data in `src/lib/site.ts`** (keep `CONTACT` as is):

```ts
export interface NavLink {
  href: string;
  label: string;
  /** One line under the link in the phone menu. */
  description: string;
  /** Small tag next to the label (e.g. "Pronto"). */
  tag?: string;
}

/** The navbar: two ways to create a label, and the shop. */
export const NAV_LINKS: readonly NavLink[] = [
  {
    href: "/etiquetas-digitales",
    label: "Etiqueta digital",
    description: "Cualquier forma y tamaño, resistente.",
  },
  {
    href: "/etiquetas-laser",
    label: "Etiqueta láser",
    description: "Más económica, en hojas carta.",
    tag: "Pronto",
  },
  {
    href: "/tienda",
    label: "Tienda",
    description: "Hojas, impresoras, rollos, ribbons y DinLabel.",
  },
];

/** Where "Crear etiqueta" goes. */
export const CREATE_LABEL_HREF = "/etiquetas-digitales";
```

- [ ] **Step 3: Rewrite `src/components/site/site-header.tsx`:**

```tsx
"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CartButton } from "@/components/cart/cart-button";
import { ModeToggle } from "@/components/mode-toggle";
import { UserMenu } from "@/components/site/user-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { CREATE_LABEL_HREF, NAV_LINKS } from "@/lib/site";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 h-(--header-h) border-b backdrop-blur">
      <div className="mx-auto flex h-full max-w-7xl items-center gap-6 px-4 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Etiqueta<span className="text-brand-ink">Ya</span>
        </Link>

        <nav aria-label="Principal" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active && "text-foreground bg-muted",
                    )}
                  >
                    {link.label}
                    {link.tag ? (
                      <span className="bg-brand/10 text-brand-ink rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                        {link.tag}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <CartButton />
          <UserMenu />
          <ModeToggle />
          <Link
            href={CREATE_LABEL_HREF}
            className={cn(buttonVariants(), "hidden md:inline-flex")}
          >
            Crear etiqueta
          </Link>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Abrir menú"
                />
              }
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent
              side="right"
              showCloseButton={false}
              className="w-80 max-w-[85vw]"
            >
              <SheetClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-3 right-3"
                    aria-label="Cerrar menú"
                  />
                }
              >
                <XIcon />
              </SheetClose>
              <SheetHeader>
                <SheetTitle>Menú</SheetTitle>
              </SheetHeader>
              <nav aria-label="Menú principal" className="space-y-4 px-4 pb-6">
                <ul className="space-y-1">
                  {NAV_LINKS.map((link) => {
                    const active = isActive(pathname, link.href);
                    return (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "hover:bg-muted block rounded-xl px-3 py-2.5 transition-colors",
                            active && "bg-muted",
                          )}
                        >
                          <span className="flex items-center gap-2 font-medium">
                            {link.label}
                            {link.tag ? (
                              <span className="bg-brand/10 text-brand-ink rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                                {link.tag}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {link.description}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href={CREATE_LABEL_HREF}
                  onClick={() => setOpen(false)}
                  className={cn(buttonVariants({ size: "lg" }), "w-full")}
                >
                  Crear etiqueta
                </Link>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
```

(If `ModeToggle` must move into the sheet on phones to fit, keep it in the bar as today; the spec allows either as long as nothing overflows at 390 px.)

- [ ] **Step 4: Rewrite `src/components/site/site-footer.tsx`:**

```tsx
import Link from "next/link";
import { PRODUCTS } from "@/lib/catalog/products";
import { CONTACT, NAV_LINKS } from "@/lib/site";

const linkClass =
  "text-muted-foreground hover:text-foreground transition-colors";

const COLUMNS: { title: string; links: { href: string; label: string }[] }[] =
  [
    {
      title: "Crea tu etiqueta",
      links: NAV_LINKS.filter((l) => l.href !== "/tienda"),
    },
    {
      title: "Tienda",
      links: PRODUCTS.map((p) => ({ href: `/${p.slug}`, label: p.name })),
    },
    {
      title: "Mi cuenta",
      links: [{ href: "/cuenta#pedidos", label: "Mis pedidos" }],
    },
  ];

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="space-y-2">
          <p className="font-semibold">
            Etiqueta<span className="text-brand-ink">Ya</span>
          </p>
          <p className="text-muted-foreground">Monterrey, Nuevo León</p>
          {CONTACT.email ? (
            <p className="text-muted-foreground">{CONTACT.email}</p>
          ) : null}
          {CONTACT.whatsapp ? (
            <p className="text-muted-foreground">WhatsApp {CONTACT.whatsapp}</p>
          ) : null}
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title} className="space-y-2">
            <p className="font-semibold">{col.title}</p>
            <ul className="space-y-1">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground mx-auto max-w-7xl px-4 pb-8 text-xs lg:px-8">
        DinLabel es una marca de terceros.
      </p>
    </footer>
  );
}
```

- [ ] **Step 5: Update the menu e2e tests in `e2e/site.spec.ts`.**
  - Replace `"the desktop menu lists both groups"` with:

```ts
test("the desktop navbar has the three links and Crear etiqueta", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("link", { name: "Etiqueta digital" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Etiqueta láser/ })).toContainText(
    "Pronto",
  );
  await nav.getByRole("link", { name: "Tienda" }).click();
  await expect(page).toHaveURL(/\/tienda$/);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Crear etiqueta" })
    .click();
  await expect(page).toHaveURL(/\/etiquetas-digitales$/);
});
```

  (Until Task 4 adds `/tienda`, that URL assertion fails; Task 3's implementer runs this test after Task 4 is merged, or temporarily asserts only the link's `href` — prefer `await expect(nav.getByRole("link", { name: "Tienda" })).toHaveAttribute("href", "/tienda")` in this task and leave the click for Task 6.)
  - In the phone test `"the menu opens and navigates"`, change the clicked link to `menu.getByRole("link", { name: /Etiqueta digital/ })`, the expected URL to `/\/etiquetas-digitales$/`, and add before it: `await expect(menu.getByRole("link", { name: "Crear etiqueta" })).toBeVisible();`.
  - Delete `"a desktop menu closes after following a link"` (no dropdown any more).
  - In `"laser sheets: same-route navigation without a query resets the format"`, replace the two dropdown clicks with `await page.getByRole("contentinfo").getByRole("link", { name: "Hojas de etiquetas láser" }).click();`.

- [ ] **Step 6: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`, then `pnpm test:e2e e2e/site.spec.ts e2e/auth.spec.ts e2e/cart.spec.ts` → PASS. (If `NavigationMenu` in `src/components/ui/navigation-menu.tsx` is now unused, leave the file; it's a generated UI primitive.)

- [ ] **Step 7: Commit**

```bash
git add src/lib/site.ts src/lib/site.test.ts src/components/site/site-header.tsx src/components/site/site-footer.tsx e2e/site.spec.ts
git commit -m "Flat navbar with Crear etiqueta, and a footer by label and shop"
```

---

### Task 4: Tienda page and shared shop card

**Files:**
- Create: `src/components/catalog/shop-card.tsx`
- Create: `src/app/tienda/page.tsx`
- Create: `e2e/home.spec.ts` (Tienda test now; homepage tests added in Task 5)

**Interfaces:**
- Consumes: `PRODUCTS`, `fromPrice`, `formatPrice`, `findVariant`, `ProductArtwork`.
- Produces: `ShopCard({ product, compact }: { product: Product; compact?: boolean })` — a link card to `/${product.slug}`.

- [ ] **Step 1: `src/components/catalog/shop-card.tsx`:**

```tsx
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { ProductArtwork } from "@/components/catalog/product-artwork";
import {
  findVariant,
  formatPrice,
  fromPrice,
  type Product,
} from "@/lib/catalog/products";
import { cn } from "@/lib/utils";

/** A Tienda product: picture, name, one line, price, link to its page. */
export function ShopCard({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const from = fromPrice(product);
  // The sheet product shows a mid-size format; others their first variant.
  const variant = findVariant(
    product,
    product.art === "sheet" ? "20" : undefined,
  );
  return (
    <Link
      href={`/${product.slug}`}
      className="lift reveal group bg-card flex h-full flex-col gap-4 rounded-2xl border p-5"
    >
      <div
        className={cn(
          "bg-muted/50 flex items-center justify-center rounded-xl p-4",
          compact ? "h-28" : "h-40",
        )}
      >
        <ProductArtwork
          product={product}
          variant={variant}
          className={compact ? "max-h-20 max-w-32" : "max-h-32 max-w-44"}
        />
      </div>
      <div className="flex-1 space-y-1">
        <h3 className="font-semibold">{product.name}</h3>
        {compact ? null : (
          <p className="text-muted-foreground text-sm text-pretty">
            {product.tagline}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {from !== null ? `Desde ${formatPrice(from)}` : "Precio por confirmar"}
        </span>
        <ArrowRightIcon className="lift-arrow text-brand-ink size-4" />
      </div>
    </Link>
  );
}
```

- [ ] **Step 2: `src/app/tienda/page.tsx`:**

```tsx
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { ShopCard } from "@/components/catalog/shop-card";
import { PRODUCTS } from "@/lib/catalog/products";

export const metadata: Metadata = {
  title: "Tienda · EtiquetaYa",
  description:
    "Hojas de etiquetas, impresoras térmicas, rollos, ribbons y el software DinLabel para imprimir etiquetas en tu negocio.",
};

export default function TiendaPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-10 px-4 py-12 lg:px-8 lg:py-16">
      <header className="max-w-2xl space-y-3">
        <p className="rise-in text-brand-ink text-sm font-semibold tracking-wide uppercase">
          Para imprimir tú mismo
        </p>
        <h1
          className="rise-in text-4xl font-semibold tracking-tight sm:text-5xl"
          style={{ "--i": 1 } as CSSProperties}
        >
          Tienda
        </h1>
        <p
          className="rise-in text-muted-foreground text-lg text-pretty"
          style={{ "--i": 2 } as CSSProperties}
        >
          Todo para imprimir etiquetas en tu negocio.
        </p>
      </header>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {PRODUCTS.map((product) => (
          <li key={product.slug}>
            <ShopCard product={product} />
          </li>
        ))}
      </ul>
    </main>
  );
}
```

- [ ] **Step 3: e2e `e2e/home.spec.ts`:**

```ts
import { expect, test } from "@playwright/test";

test("the Tienda lists every standalone product", async ({ page }) => {
  await page.goto("/tienda");
  await expect(
    page.getByRole("heading", { level: 1, name: "Tienda" }),
  ).toBeVisible();
  const main = page.getByRole("main");
  for (const [href, name] of [
    ["/hojas-laser", "Hojas de etiquetas láser"],
    ["/rollos-termicos", "Rollos de etiquetas térmicas"],
    ["/ribbons", "Ribbons para impresoras térmicas"],
    ["/impresoras", "Impresoras térmicas"],
    ["/software", "DinLabel"],
  ] as const) {
    const card = main.locator(`a[href="${href}"]`);
    await expect(card).toContainText(name);
  }
  await main.locator('a[href="/ribbons"]').click();
  await expect(page).toHaveURL(/\/ribbons$/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Ribbons para impresoras térmicas",
    }),
  ).toBeVisible();
});
```

- [ ] **Step 4: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`, then `pnpm test:e2e e2e/home.spec.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/catalog/shop-card.tsx src/app/tienda/page.tsx e2e/home.spec.ts
git commit -m "Add the Tienda page"
```

---

### Task 5: New homepage

**Files:**
- Modify (rewrite): `src/app/page.tsx`
- Modify: `e2e/home.spec.ts`, `e2e/site.spec.ts` (homepage tests)

**Interfaces:**
- Consumes: `ShopCard` (Task 4), `PRODUCTS`, `HeroArt` (`src/components/site/hero-art.tsx`, props `className`, `gradientId`), `SheetDiagram` + `findLaserFormat`, `CREATE_LABEL_HREF`.

- [ ] **Step 1: Rewrite `src/app/page.tsx`:**

```tsx
import {
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  LockIcon,
  MapPinIcon,
  MessageCircleIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ShopCard } from "@/components/catalog/shop-card";
import { HeroArt } from "@/components/site/hero-art";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { buttonVariants } from "@/components/ui/button";
import { PRODUCTS } from "@/lib/catalog/products";
import { findLaserFormat } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

const STEPS = [
  {
    title: "Sube tu diseño",
    text: "PDF, PNG, JPG, SVG o AI. Lo ves sobre tu etiqueta al momento.",
  },
  {
    title: "Elige tamaño y cantidad",
    text: "Forma, material y acabado, con el precio en vivo.",
  },
  {
    title: "Paga y recoge",
    text: "Pagas en línea, las imprimimos y te avisamos cuando estén listas.",
  },
];

const COMPARISON: { row: string; digital: string; laser: string }[] = [
  {
    row: "Material",
    digital: "Papel satinado o plástico (BOPP)",
    laser: "Papel",
  },
  {
    row: "Forma y tamaño",
    digital: "La que quieras",
    laser: "6 tamaños estándar en hoja carta",
  },
  {
    row: "Resistencia",
    digital: "Resiste agua y roce (con laminado)",
    laser: "Uso en interiores",
  },
  {
    row: "Ideal para",
    digital: "Productos para vender",
    laser: "Precios, códigos, regalos, sobres",
  },
  { row: "Precio", digital: "$$", laser: "$ · más económica" },
];

const TRUST = [
  {
    icon: MapPinIcon,
    title: "Hecho en Monterrey",
    text: "Imprimimos y cortamos aquí.",
  },
  {
    icon: EyeIcon,
    title: "Vista previa al instante",
    text: "Ves tu etiqueta antes de pagar.",
  },
  {
    icon: LockIcon,
    title: "Pago seguro",
    text: "Con tarjeta, procesado por Stripe.",
  },
  {
    icon: MessageCircleIcon,
    title: "Te ayudamos",
    text: "¿Dudas con tu diseño? Escríbenos.",
  },
];

const eyebrow =
  "text-brand-ink text-sm font-semibold tracking-wide uppercase";
const soonTag =
  "bg-muted text-muted-foreground inline-flex rounded-full px-2.5 py-1 text-xs font-semibold";

export default function Home() {
  return (
    <main className="flex-1">
      {/* Hero: what you can do, and the two ways to do it */}
      <section className="mx-auto max-w-7xl space-y-10 px-4 py-14 lg:px-8 lg:py-20">
        <div className="max-w-3xl space-y-4">
          <p className={cn("rise-in", eyebrow)}>Impresas en Monterrey</p>
          <h1
            className="rise-in text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
            style={stagger(1)}
          >
            Tus etiquetas, con tu diseño
          </h1>
          <p
            className="rise-in text-muted-foreground max-w-2xl text-lg text-pretty"
            style={stagger(2)}
          >
            Sube tu archivo, elige cómo la quieres y nosotros la imprimimos. Ves
            el resultado y el precio al instante.
          </p>
        </div>

        <div
          className="rise-in grid gap-6 md:grid-cols-2"
          style={stagger(3)}
        >
          <article className="bg-card ring-brand/30 flex flex-col gap-5 rounded-3xl border p-6 shadow-lg ring-1 shadow-[color-mix(in_oklch,var(--brand)_18%,transparent)] sm:p-8">
            <div className="bg-brand/5 flex h-40 items-center justify-center rounded-2xl">
              <HeroArt className="max-w-56" gradientId="home-digital" />
            </div>
            <div className="flex-1 space-y-3">
              <span className="bg-brand/10 text-brand-ink inline-flex rounded-full px-2.5 py-1 text-xs font-semibold">
                La más resistente
              </span>
              <h2 className="text-2xl font-semibold tracking-tight">
                Etiqueta digital
              </h2>
              <p className="text-muted-foreground text-pretty">
                Cualquier forma y tamaño, en papel satinado o plástico
                resistente al agua.
              </p>
              <p className="flex items-start gap-2 text-sm">
                <CheckIcon className="text-brand-ink mt-0.5 size-4 shrink-0" />
                Ideal para productos: frascos, botellas, cajas, cosméticos
              </p>
            </div>
            <Link
              href="/etiquetas-digitales"
              className={cn(buttonVariants({ size: "lg" }), "h-11 text-base")}
            >
              Crear etiqueta digital
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </article>

          <article className="bg-card flex flex-col gap-5 rounded-3xl border p-6 sm:p-8">
            <div className="bg-muted/50 flex h-40 items-center justify-center rounded-2xl">
              <SheetDiagram
                format={findLaserFormat("20")!}
                className="max-h-32 max-w-24"
              />
            </div>
            <div className="flex-1 space-y-3">
              <span className={soonTag}>Próximamente · Más económica</span>
              <h2 className="text-2xl font-semibold tracking-tight">
                Etiqueta láser
              </h2>
              <p className="text-muted-foreground text-pretty">
                En hojas tamaño carta, en 6 tamaños estándar. A color o blanco y
                negro.
              </p>
              <p className="flex items-start gap-2 text-sm">
                <CheckIcon className="text-brand-ink mt-0.5 size-4 shrink-0" />
                Ideal para precios, códigos de barras y regalos
              </p>
            </div>
            <Link
              href="/etiquetas-laser"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "h-11 text-base",
              )}
            >
              Ver formatos
            </Link>
          </article>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-muted/40 border-y">
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-14 lg:px-8">
          <div className="space-y-2">
            <p className={eyebrow}>Así de fácil</p>
            <h2 className="reveal text-3xl font-semibold tracking-tight">
              Cómo funciona
            </h2>
          </div>
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="reveal bg-card space-y-2 rounded-2xl border p-6"
              >
                <span className="bg-primary text-primary-foreground inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold">
                  {i + 1}
                </span>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-muted-foreground text-sm">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Which one */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-14 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <p className={eyebrow}>¿Cuál elijo?</p>
          <h2 className="reveal text-3xl font-semibold tracking-tight">
            Digital o láser
          </h2>
          <p className="text-muted-foreground text-pretty">
            Si tu etiqueta va en un producto que vendes, elige digital. Si
            buscas lo más económico para uso diario, láser.
          </p>
        </div>
        <div className="reveal overflow-x-auto rounded-2xl border">
          <table className="bg-card w-full min-w-[34rem] text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">
                  <span className="sr-only">Característica</span>
                </th>
                <th className="px-4 py-3 font-semibold">Etiqueta digital</th>
                <th className="px-4 py-3 font-semibold">
                  Etiqueta láser{" "}
                  <span className="text-muted-foreground ml-1 text-xs font-medium">
                    Próximamente
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {COMPARISON.map((r) => (
                <tr key={r.row}>
                  <th
                    scope="row"
                    className="text-muted-foreground px-4 py-3 text-left font-normal"
                  >
                    {r.row}
                  </th>
                  <td className="px-4 py-3">{r.digital}</td>
                  <td className="px-4 py-3">{r.laser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shop */}
      <section className="bg-muted/40 border-y">
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-14 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className={eyebrow}>Tienda</p>
              <h2 className="reveal text-3xl font-semibold tracking-tight">
                Para imprimir tú mismo
              </h2>
              <p className="text-muted-foreground">
                Todo para imprimir etiquetas en tu negocio.
              </p>
            </div>
            <Link
              href="/tienda"
              className={buttonVariants({ variant: "outline" })}
            >
              Ver tienda
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PRODUCTS.map((product) => (
              <li key={product.slug}>
                <ShopCard product={product} compact />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-7xl px-4 py-14 lg:px-8">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(({ icon: Icon, title, text }) => (
            <li key={title} className="reveal flex gap-3">
              <span className="bg-brand/10 text-brand-ink flex size-10 shrink-0 items-center justify-center rounded-xl">
                <Icon className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-muted-foreground text-sm">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
```

If `HeroArt` or `SheetDiagram` ignore `max-h-*` sizing, size them through their existing `className` the way the old homepage did (`HeroArt className="max-w-40"`, `SheetDiagram className="max-w-28"`), keeping the art inside its 10rem box.

- [ ] **Step 2: Homepage e2e** — append to `e2e/home.spec.ts`:

```ts
test("the hero explains the two kinds of label", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Tus etiquetas, con tu diseño",
    }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 2, name: "Etiqueta digital" }),
  ).toBeVisible();
  await expect(main.getByText("Próximamente · Más económica")).toBeVisible();
  await main.getByRole("link", { name: "Crear etiqueta digital" }).click();
  await expect(page).toHaveURL(/\/etiquetas-digitales$/);
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Ver formatos" }).click();
  await expect(page).toHaveURL(/\/etiquetas-laser$/);
});

test("the homepage links to the Tienda", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Ver tienda" }).click();
  await expect(page).toHaveURL(/\/tienda$/);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the homepage does not scroll sideways", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
```

- [ ] **Step 3: Update `e2e/site.spec.ts` homepage tests.**
  - Delete `"Ver productos scrolls to the catalog"` (the button is gone).
  - In `"home links to every page, and each page has a heading"`, set `ROUTES` to `["/etiquetas-digitales", "/etiquetas-laser", "/tienda", "/hojas-laser", "/rollos-termicos", "/ribbons", "/impresoras", "/software"]`.
  - In `"the desktop navbar has the three links and Crear etiqueta"` (Task 3), restore the `Tienda` click + `/tienda` URL assertion if Task 3 replaced it with an `href` check.

- [ ] **Step 4: Verify**

Run: `pnpm test && npx tsc --noEmit && pnpm lint && pnpm format:check && pnpm build`, then `pnpm test:e2e` (whole suite) → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/page.tsx e2e/home.spec.ts e2e/site.spec.ts
git commit -m "Rebuild the homepage around the two kinds of label"
```

---

### Task 6: Docs and visual check

**Files:**
- Modify: `CLAUDE.md` (navigation/homepage/Tienda notes; file map: `src/app/tienda/`, `src/app/ribbons/`, `src/components/catalog/shop-card.tsx`, `src/lib/site.ts` `NAV_LINKS`)

- [ ] **Step 1:** Update CLAUDE.md: the navbar is flat (`NAV_LINKS` in `src/lib/site.ts`; "Crear etiqueta" → `CREATE_LABEL_HREF`); `/tienda` lists `PRODUCTS` via `ShopCard`; ribbons is a placeholder product; the theme is "D · Confianza" in `globals.css` (no palette switcher). Remove any mention of `NAV_GROUPS` or dropdown menus.

- [ ] **Step 2: Screenshots** (for the human review; not committed). With the dev server running, write a throwaway Playwright script in the session scratchpad (not in the repo) that captures, in light and dark (`page.emulateMedia({ colorScheme })`), at 1280×900 and 390×844: `/` (full page, after scrolling to the bottom so `reveal` sections appear), `/tienda`, and the phone menu open. Report the file paths.

- [ ] **Step 3: Verify** `pnpm format:check` (CLAUDE.md is formatted by prettier).

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "Document the new navbar, homepage and Tienda"
```
