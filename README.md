# EtiquetaYa

Online store and label configurator for **[etiquetaya.com](https://etiquetaya.com)** — custom printed and laser-cut labels, made in Monterrey, Nuevo León.

Customers upload their design, choose material, lamination, size and shape, and see a live preview update with every change before ordering.

## What we sell

### 1. Custom printed labels (configurator)

Printed on our digital label printer and contour-cut with its laser cutter.

- **Upload:** PDF, AI, CDR, PNG (anything exported from Canva, Illustrator, CorelDRAW, etc.)
- **Material:** Satín brillante · BOPP blanco
- **Finish:** Sin laminar · laminado brillante · laminado mate
- **Size & shape:** rectángulo, redondeada, círculo or óvalo, laser-cut and nested on 11×17 tabloid sheets
- **Margen:** Sin margen, 1/16, 1/8 or 1/4 in; it insets the artwork, so size and price don't change
- **Cantidad:** whole tabloid sheets, 40-sheet minimum, quick picks of 40/50/100/200 planillas

### 2. Printers, software and blank labels (catalog)

For customers who print their own shipping and barcode labels.

- **Compact thermal transfer printers** — up to 4" wide
- **DinLabel label software** — [dinlabel.com](https://www.dinlabel.com/)
- **Thermal transfer rolls** (white, 500 labels/roll): 4×6, 4×4, 4×2, 4×1
- **Laser label sheets** (packs of 100 sheets): 4, 6, 14, 20, 80 or 84 labels per sheet

Routes: `/` (home), `/etiquetas-digitales` (configurator), `/etiquetas-laser`, `/hojas-laser`, `/rollos-termicos`, `/impresoras`, `/software`.

## Stack

- [Next.js](https://nextjs.org) (App Router, Turbopack) + [TypeScript](https://www.typescriptlang.org)
- [Tailwind CSS](https://tailwindcss.com) + [shadcn/ui](https://ui.shadcn.com) (on `@base-ui/react`)
- [next-themes](https://github.com/pacocoursey/next-themes) for dark mode
- Prettier, ESLint, Husky + lint-staged pre-commit checks

Bootstrapped from [nextjs-ts-shadcn-template](https://github.com/Aguirregzz97/nextjs-ts-shadcn-template).

## Requirements

- [Node.js](https://nodejs.org) 20.9+ (CI runs on 24)
- [pnpm](https://pnpm.io) — version pinned via `packageManager`; run `corepack enable` to pick it up

## Getting started

```bash
pnpm install   # also sets up the pre-commit hook
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment

- `BANXICO_TOKEN` (optional) — Banxico SIE API token for the USD→MXN FIX rate.
  Get one free at https://www.banxico.org.mx/SieAPIRest/service/v1/token and put
  it in `.env.local`. Without it, prices use the fallback rate in
  `src/lib/configurator/pricing-config.ts`.

## Scripts

- `pnpm dev` — dev server
- `pnpm build` / `pnpm start` — production build / serve it
- `pnpm lint` — ESLint
- `pnpm format` / `pnpm format:check` — Prettier
- `pnpm test` — unit tests (Vitest)
- `pnpm test:e2e` — end-to-end tests (Playwright)

## Adding UI components

shadcn/ui copies component source into `src/components/ui/`. Install a component before using it:

```bash
pnpm dlx shadcn@latest add <component>
```

## Working with Claude Code

See [`CLAUDE.md`](./CLAUDE.md) for project context, conventions and version constraints, and [`.claude/skills/shipping-changes`](./.claude/skills/shipping-changes/SKILL.md) for the development workflow.
