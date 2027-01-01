# CLAUDE.md

Guidance for Claude Code (and other coding agents) working in this repository.

## What this is

EtiquetaYa (etiquetaya.com) — a label print shop in Monterrey, Nuevo León,
Mexico. Two product lines:

1. **Custom label configurator (the core of the site)**, shown to customers
   as "Etiquetas para productos" (`/etiquetas-para-productos`; internally
   "digital"). Customer uploads a
   design (PDF, AI, CDR, PNG — typically exported from Canva, Illustrator or
   CorelDRAW), picks material, lamination, size and shape, and sees a live
   preview that updates on every change. Orders are printed on a digital
   label printer and contour-cut with its laser cutter, so no
   custom dies are needed. Options: Satín brillante or BOPP blanco; sin
   laminar, laminado brillante or mate; shapes rectángulo, redondeada,
   círculo and óvalo, nested on 11×17 tabloid sheets.
2. **Catalog e-commerce** for customers who print their own labels: compact
   thermal transfer printers (up to 4" wide), DinLabel software
   (dinlabel.com — a third-party brand, not ours; bought on dinlabel.com:
   its page links there instead of a price, the Tienda cards say "Se compra
   en dinlabel.com", the cart refuses it and old cart lines show as
   unavailable, "Pedir de nuevo" skips it; `soldElsewhere` in
   `src/lib/catalog/products.ts`), blank
   thermal transfer rolls (4×6, 4×4, 4×2, 4×1; 500 labels/roll), and blank
   laser label sheets (1, 2, 30, 50, 80, 84 per sheet; packs whose size is an
   admin setting, 100 sheets by default).

Custom **laser labels**, shown as "Etiquetas en hoja carta"
(`/etiquetas-en-hoja`; internally "laser"), sit between the two: printed by
us on letter sheets, in six formats, black and white or color.

Customers pick by use, not technology: every customer-facing word about the
two custom labels (names, uses with icons, the three "how it's made" steps,
the link to the other kind, the home FAQ) lives in `src/lib/label-kinds.ts`.
Each use chip has its own page ("Etiquetas para salsas",
`/etiquetas-para-salsas`; twelve, one per chip, in `src/lib/label-uses.ts`,
rendered by `src/app/[uso]/page.tsx`, built ahead of time; any other
single-segment address is a 404 and every real route's folder wins): which
options suit that use and why, tips, its own questions plus three from the
home FAQ, the kind's steps, and "Crear mi etiqueta", which opens the
designer with those options (`/etiquetas-para-productos?material=bopp&acabado=mate&forma=ovalo`,
parsed by `src/lib/configurator/preset.ts`, applied by `stateWithPreset`;
`/etiquetas-en-hoja?formato=30&impresion=color`). The designers keep their
work across navigation (key "new"): a later link with options applies them
over the design in progress (`applyPreset`; the laser designer's link
effect), and one without (the header's) changes nothing. The chips link
only on the home page's cards; above the designers they stay plain, so
leaving never loses a design. They're in the sitemap,
each with a share image and a BreadcrumbList; photo slots in
`PHOTOS.usos`. Claims stay within what the materials and FAQ already say;
laser pages say that every label of a sheet carries the same design.
The old paths `/etiquetas-digitales` and `/etiquetas-laser` redirect there
(`next.config.ts`, query kept, so old `?editar=` / `?pedido=` links work).
Paid orders keep their frozen line titles; admin and Ajustes add a staff hint
("Para productos (digital)", "En hoja carta (láser)").

Started from the `nextjs-ts-shadcn-template` boilerplate; the database, auth,
cart, design-file storage and Stripe checkout now exist.

## Audience & language

- Customer-facing copy is **Spanish (Mexico)** — `lang="es-MX"`. Prices in
  **MXN**. Dimensions for labels are given in **inches** (industry standard
  for these products, e.g. 4×6), not cm.
- Code, identifiers, comments and commits are in English.

## Domain glossary

- **Satín brillante** — glossy coated paper ("Papel Brillante" in the
  workbook); paper look and feel. **BOPP blanco** is the film option.
- **Laminado brillante / mate** — gloss / matte protective laminate over the print.
- **Planilla (tabloide)** — the 11" × 17" sheet custom labels are printed on
  (printable area 9.89763" × 15.8937", 2 mm between labels). Labels are nested
  on it and laser-cut; price is per sheet plus a per-job charge ("cargo por
  trabajo", MXN), with a minimum number of sheets (both in the admin settings;
  the workbook's minimum was 40). Formulas and
  costs come from the owner's workbook "Cotizador Planillas CT" — see
  `src/lib/configurator/pricing-config.ts` and `sheet-layout.ts`.
- **BOPP** — biaxially-oriented polypropylene film; waterproof, oil- and
  tear-resistant.
- **Thermal transfer (térmica de transferencia)** — ribbon-based printing on
  the compact printers; the blank rolls are for these.
- **Etiqueta láser (por hoja)** — blank sheets for an ordinary home or
  office printer (laser or inkjet), sold by labels-per-sheet layout.
- **Suaje / corte** — die / cut. Here cutting is done by laser, so no custom die is needed.

## Stack & versions

- **Next.js 16** (App Router, Turbopack, React Server Components by default)
- **React 19**
- **TypeScript 6**, pinned below 7 on purpose — see [Version constraints](#version-constraints)
- **Tailwind CSS 4** (CSS-first config, no `tailwind.config.ts`; theme tokens live in `src/app/globals.css`)
- The site uses the "Azul marino" palette defined in `src/app/globals.css`; the emails, Open Graph cards and Stripe's payment form mirror it as hex (`src/lib/orders/email-parts.ts`, `src/lib/og/card.tsx`, `payment-step.tsx`).
  Light mode is a mid gray page with white cards that stand out, a navy button with white text and a lighter navy for links and highlights. Dark mode is "Carbón": neutral dark gray (not near-black), each layer one step lighter, with a medium blue only on buttons, links and highlights (white button text). Paper in illustrations (`fill-paper`) stays white in both themes.
  Status colors are tokens too (`globals.css`, light and dark): `success` and `warning` for text and dots, `success-soft` and `warning-soft` for their tinted surfaces, and `destructive` (deep enough for red text on its own tint); the admin uses no hand-picked amber/emerald. Light `--muted-foreground` keeps 4.5:1 on the gray `muted` surface.
- The logo (tag + "Etiqueta" + "ya") is `BrandLogo` (`src/components/site/brand-logo.tsx`) in the store header, footer and admin header: SVGs in `public/brand/` (traced from the owner's Dec 2026 artwork; light #101621 + #1D438C, dark #F4F5F7 + #9DB8E9, both rendered and swapped by the `dark` class so nothing flashes), plus square tag icons (`etiquetaya-icon-*.svg`). Elsewhere, on navy backgrounds, always the dark-theme version (white + light blue): the emails' header shows `etiquetaya-logo-email.png` (a PNG, since Gmail and Outlook don't show SVG; fixed size, alt "EtiquetaYa"; `frame()` in `email-parts.ts`), loaded from the public production site (`VERCEL_PROJECT_PRODUCTION_URL`; previews and localhost aren't reachable by mail clients), else the email's `origin`; the share images (`og/card.tsx`) embed `etiquetaya-logo-dark.svg`. The browser and iPhone icons are `src/app/icon.svg`, `favicon.ico` (16/32/48 px, made from it) and `apple-icon.png` (a thickened white tag on navy, readable at 16 px). Stripe receipts and Facturapi PDFs take their logo from each Dashboard (Branding), not from code. In text the name stays "EtiquetaYa".
- Type is **Archivo** (one family, `next/font` with the `wdth` axis): body at normal width, `h1`/`h2` at 112.5% (`globals.css`), the home headline at 125%. The magenta `--cut` token is only for laser cut lines (CutContour), never as a general accent.
- **shadcn/ui**, style `base-nova`, built on **`@base-ui/react`** primitives (not Radix)
- **next-themes** for dark mode
- **pnpm** as the package manager (version pinned via `packageManager` in `package.json`)

## Commands

```bash
pnpm install       # also runs `prepare` → sets up the husky pre-commit hook
pnpm dev           # start the dev server (Turbopack)
pnpm build         # production build
pnpm start         # run the production build
pnpm lint          # eslint
pnpm format        # prettier --write .
pnpm format:check  # prettier --check .
npx tsc --noEmit   # type-check only (no dedicated package script)
pnpm test          # vitest unit tests (src/**/*.test.ts)
pnpm test:db       # DB-level vitest (*.db.test.ts) against staging via .env.local; local + weekly Staging tests
pnpm test:e2e      # playwright end-to-end tests (e2e/)
pnpm db:check      # verify the database connection
pnpm db:generate   # generate a migration from src/lib/db/schema.ts into drizzle/
pnpm db:migrate    # apply pending migrations
pnpm db:migrate:deploy  # production deploys only: runs after `next build` (vercel.ts)
pnpm db:studio     # browse the database in Drizzle Studio
pnpm auth:set-role <email> <role>  # customer|staff|owner (DB that DATABASE_URL points at)
```

With `ENV=local` in `.env.local`, `pnpm dev` shows an internal "Desglose de
costos · solo local" panel on `/etiquetas-para-productos`, `/etiquetas-en-hoja` and
the Tienda product pages (`showInternalCosts()` in `src/lib/internal-costs.ts`;
shared panel `src/components/pricing/internal-breakdown.tsx`).

`/etiquetas-para-productos` converts USD costs to MXN with Banxico's FIX rate. Put
`BANXICO_TOKEN=<token>` in `.env.local` (free token:
https://www.banxico.org.mx/SieAPIRest/service/v1/token). Without it the page
uses `FALLBACK_MXN_PER_USD` from `pricing-config.ts`.

Design-file uploads go to a private **Vercel Blob** store. Production uses
`ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN` (store `etiqueta-ya-designs`, read only
when `VERCEL_ENV=production`); Preview and local dev use
`ETIQUETA_YA_DESIGNS_STAGING_READ_WRITE_TOKEN` (store
`etiqueta-ya-designs-staging`), which must be in `.env.local`. Both are
connected to Production and Preview in Vercel. Vercel "Secret" variables can't
be pulled with `vercel env pull`, so copy the staging token from the Blob
store page in the dashboard.

The database is **Neon Postgres**, provisioned through the Vercel Marketplace
and accessed with **Drizzle** (`src/lib/db`, server-only; use `getDb()`).
`vercel env pull` writes `DATABASE_URL` (pooled, used by the app) and
`DATABASE_URL_UNPOOLED` (direct, used by drizzle-kit for migrations) into
`.env.local`.

Neon branches per Vercel environment:

| Vercel environment | Neon branch | How it's wired                                    |
| ------------------ | ----------- | ------------------------------------------------- |
| Production         | `main`      | Marketplace connection (production only)          |
| Preview            | `staging`   | Project env vars set by hand from `neonctl`       |
| Development        | `staging`   | Same; `vercel env pull` puts them in `.env.local` |

So `pnpm db:migrate` locally migrates **staging**. Production is migrated
automatically: `vercel.ts` makes the Vercel build run `pnpm db:migrate:deploy`
(production only) after a successful `next build` and before the deploy goes
live, so a failed migration fails the deploy.
Workflow: edit `src/lib/db/schema.ts` → `pnpm db:generate` → review the SQL →
`pnpm db:migrate` (staging) → commit schema + `drizzle/` together. CI fails if
the schema changed without a generated migration. Keep migrations compatible
with the code already live (add first; drop or rename in a later deploy).
An Instant Rollback reuses an old build and never reverts the schema, which is
another reason migrations must stay backward-compatible. Migrations aren't
locked: fine while the Hobby plan runs one build at a time; add a
`pg_advisory_lock` before allowing concurrent production builds.
Rolling back to a build from before the design-file change hides custom-label
cart lines saved in the new `{ designFileId, fileName, format }` format (the
old build only understands `pathname`); fix forward instead of rolling back
across it.
Reset staging to a fresh copy of production with
`npx neonctl branches reset staging --parent --project-id $NEON_PROJECT_ID`.

**Auth** is Better Auth (`better-auth`, pinned) with Google only, stored in
Neon via Drizzle. Signing in is always optional; only `/cuenta` requires it.
Config: `src/lib/auth/options.ts`; server access via `getSession()` in
`src/lib/auth/server.ts` (server-only); browser via `src/lib/auth/client.ts`.
The header reads the session client-side so pages stay static. Auth tables
live in `src/lib/db/auth-schema.ts`, generated with
`npx -y auth@1.7.25 generate --config scripts/auth-cli.config.ts --output src/lib/db/auth-schema.ts --yes`
(regenerate after changing auth options, then `pnpm db:generate`).
Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`,
`BETTER_AUTH_URL`. Google redirect URIs are registered for localhost and
`etiqueta-ya.vercel.app` only, so Google sign-in doesn't work on preview
URLs. `BETTER_AUTH_URL` is `https://etiqueta-ya.vercel.app`, so Google sign-in
only works from that address (not per-deployment or `-git-` aliases).

**Cart** (`src/lib/cart/`, `src/components/cart/`, `/carrito`). Guests keep
their cart in localStorage under `etiquetaya:cart:v1`; signed-in customers
keep it in the `cart_item` table (`src/lib/db/cart-schema.ts`, migration
`drizzle/0002_*`). On sign-in a guest cart merges into the account through
`mergeGuestCart` (`src/lib/cart/actions.ts`), which skips guest lines already
paid for. Whenever a signed-in request drops the `ey_guest` cookie (the merge,
or any signed-in `getCart`), the guest's orders move to the account first
(`claimGuestOrders`, same shared-browser model as the design files).
`CartProvider` sends signed-in changes to the server one at a time through a
queue.

- Items are `{ id, kind, config, quantity, addedAt }`. Prices are never
  stored: they're computed from `config` (catalog price, or the configurator
  quote at the current exchange rate). Unpriced lines show "Precio por
  confirmar". Lines for a product, variant or laser format that was later
  removed still load (each kind's stored `schema` is loose; `newSchema` is
  strict for new adds) and are described with `unavailable: true`: no price,
  no quantity or "Editar", only "Quitar". Limits: 50 lines, quantity 1–999.
- Adding a product type: create `src/lib/cart/kinds/<kind>.ts` (schema,
  describe, price, sameLine), add the kind to `ITEM_KINDS` in
  `src/lib/cart/types.ts` and to `KINDS` in `src/lib/cart/kinds/index.ts`,
  and add tests.
- **Design files** (`src/lib/design-files/`, `src/lib/db/design-file-schema.ts`,
  table `design_file`). Each upload is an owned row: the owner is the signed-in
  user (`owner_user_id`) or the guest's `ey_guest` cookie (`owner_guest_id`, an
  unguessable UUID). Uploads go prepare (`prepareDesignUpload`, creates the row
  and its `designs/<id>.<ext>` pathname) → upload (browser → private Blob via
  `/api/designs/upload`, which only issues tokens for a row prepared by that
  user) → finish (`finishDesignUpload`, sets `uploaded_at` and stores a small
  artwork thumbnail). Only the owner can fetch `/api/design-files/[id]` and
  `/api/design-files/[id]/thumbnail`; anyone else gets a 404, except staff on
  files used by paid or awaiting-payment orders (see Checkout below). Guest rows move
  to the account in two places on sign-in: the cart merge (`mergeGuestCart`)
  moves the designs of the merged guest items (`claimGuestDesignFiles`), and
  `claimGuestOrders` moves the designs of the guest's orders with them; afterwards the `ey_guest` cookie is deleted (`clearGuestId`, also on
  any signed-in `getCart`), so later anonymous uploads in that browser get a
  fresh id. **Upload limit:** `prepareDesignUpload` refuses ("Subiste
  muchos diseños en poco tiempo…") past 20 files an hour per account or
  guest browser, or 300 files / 5 GB an hour per IP address (high: mobile
  carriers share addresses) (`src/lib/design-files/rate-limit.ts`).
  `prepareDesignRow` (`server.ts`) does it in one batch: an advisory lock
  for the address (else the owner), the insert, then the counts, deleting
  the row when over, so simultaneous requests can't all pass. The address
  is stored only as a keyed hash (`design_file.ip_hash`, HMAC with
  `BETTER_AUTH_SECRET`; none without the secret); loopback and private
  addresses don't count (`clientIp`: local development and test runs,
  where Next fills in the socket's address), so only the owner limit
  applies there. **Cleanup:** a daily Vercel Cron (`vercel.ts`, 09:00 UTC,
  production only) calls `/api/cron/design-cleanup`, which needs
  `Authorization: Bearer <CRON_SECRET>` (env `CRON_SECRET`: its own value in
  Production, the staging one in Preview, Development and `.env.local`;
  without it every call is 401) and accepts `?dry=1` to only report. It
  deletes designs on no order (any status) and in no signed-in cart whose
  owner hasn't used them for 30 days (`last_used_at`, set at most once a day
  when the owner loads the file or its thumbnail, i.e. opens the cart or
  edits the line; else `uploaded_at`), and uploads never finished after a
  day (`cleanup-rules.ts`; guest carts are only in the browser, hence the
  "last used" signal), then stored files left with no row after a day (a
  failed delete; legacy inline cart designs count as used); at most 500 of
  each per run. Rows go first in one statement that re-checks the
  conditions (`cleanup.ts`); if one disappears during a checkout,
  `startCheckout` catches the foreign key error and reports that line like
  its own check does ("No pudimos usar este diseño"), so an order never
  loses its artwork.
- Digital-label lines reference their file as `config.design.designFileId`, and
  the cart draws the label with the artwork from
  `/api/design-files/<id>/thumbnail`. Lines added before `design_file` existed
  carry the old inline `{ pathname, thumbnail }` design: they still render but
  have no "Editar". Only lines with a `designFileId` are editable.
- **Digital size reset.** The configurator remembers the size it fitted to
  the uploaded artwork (`designSizeIn`, `designSizeFor` in
  `src/lib/configurator/state.ts`, also set when a cart line is restored);
  once the size differs, "Usar el tamaño de mi diseño (…)" puts it back.
- **Planilla tips** (`src/lib/configurator/planilla-tips.ts`, pure). Once
  a design is uploaded, "Forma y tamaño" offers a barely smaller size of
  the same proportion (at most 3 % a side, `MAX_SHRINK`, measured from the
  design's own size while the label is near it, so taking the tip again
  can't keep shrinking) that fits more per
  planilla and saves at least 10 % of the total (`MIN_SAVING`; about one
  common size in five), with "Usar …" (`cheaperSize`); and "Cantidad" says
  when the registration-mark keep-out leaves labels out ("caben 44 en
  lugar de 47", `labelsLostToMarks`). "Ajustar planilla" draws that
  keep-out around each mark (`markKeepOutIn` in `sheet-layout.ts`, the same
  radius the layout enforces).
- **"Revisa tu diseño".** In both designers, "Agregar al carrito" /
  "Actualizar carrito" first opens a dialog
  (`src/components/design-review/design-review-dialog.tsx`): "Etiqueta"
  (one label as it prints, `PreviewStage` / `FittedLabel`) or "Planilla" /
  "Hoja" (the whole sheet, `SheetPreview` / `FittedSheet`), what was
  chosen (the labels delivered, not typed) and the total, the warnings
  already found (white border via `useWhiteFrame` in `file-drop.tsx`, low
  resolution, no preview, extra PDF pages; laser: a "llenar" fit the
  customer chose that crops the design, and "blanco y negro" turning
  colors gray) and a short checklist. No checkbox: confirming is one
  click. A full or loading cart says so before the dialog opens. Nothing
  uploads until it's confirmed. E2e specs confirm it with
  `confirmDesignReview` (`e2e/fixtures/review.ts`). Every preview (also
  the configurator's label view, `PreviewStage`) draws a copy shrunk to
  its on-screen size (`useSharpSrc`, levels up to 2048 px), so fine text
  stays sharp.
- **White frame warning.** Designs print as uploaded, so a blank (white or
  transparent) frame around the artwork, often an export's empty bleed area,
  prints as a white border. The digital upload step measures it in the
  browser (`src/lib/design-file/blank-border.ts`: blank on all four sides
  of the printed label after the cover crop, at least 0.5 mm) and says so
  ("Tu diseño tiene un borde blanco", with its width in mm). Laser labels
  don't warn.
- **PDF TrimBox.** Exports with bleed make the page bigger than the label
  and record the label as the TrimBox. Uploads since Dec 2026 are read as
  their TrimBox (when it's a plausible label inside the crop box,
  `designRect` in `src/lib/design-file/pdf-box.ts`), in both designers and
  their print files; the browser marks the upload (`prepareDesignUpload`
  `pdfBox`, column `design_file.pdf_box` = "trim"), `/api/design-files/[id]`
  says so in `X-Pdf-Box`, and editing, ordering again, the admin previews
  and the print routes read it the same way. Older rows (null) keep the
  whole crop box, so their files print exactly as before. pdf.js doesn't
  expose the TrimBox, so `load-pdf.ts` reads it with pdf-lib (only files up
  to 15 MB; larger ones, and files pdf-lib can't parse, are stored as crop).
  Rolling back to a build from before `pdf_box` prints the "trim" uploads
  made since with their whole page (the export's bleed as a white border,
  unlike what the customer saw and paid for); fix forward instead of
  rolling back across it.
- **Editing from the cart.** "Editar" links to
  `/etiquetas-para-productos?editar=<lineId>`. The configurator then shows "Editando
  un producto de tu carrito" and the button "Actualizar carrito", which replaces
  that same line (`replaceCartItem`) and returns to `/carrito`. Laser lines do
  the same at `/etiquetas-en-hoja?editar=<lineId>`; each kind's editor path is in
  `KIND_EDIT_PATH` (`src/lib/cart/kinds/index.ts`).
- **Laser labels** (`/etiquetas-en-hoja`, `src/components/laser/`). Six
  formats in `src/lib/laser/formats.ts`, id = labels per sheet, always in the
  order `1, 2, 30, 50, 80, 84`: `1` (2537, 8.5 × 11 in), `2` (2539, 8.5 × 5.5),
  `30` (0530, 2.625 × 1), `50` (5030, 1.5 × 1), `80` (2538, 1.75 × 0.5),
  `84` (2540 "Micro", 1.25 × 0.75, 6 × 14). Sheet margins and gaps are the
  owner's measurements (Dec 2026; the defaults are centered, checked by
  `formats.test.ts`) and editable in `/admin/ajustes`, which doesn't check
  centering. Pricing
  (`src/lib/laser/pricing.ts`) is the same in every format: one cost per sheet
  (USD, separate for bw and color) and a per-job charge (MXN), all from the
  laser settings. Sheets = max(minSheets, ceil(labels / perSheet)); subtotal =
  sheet USD ÷ (1 − utilidad − comisión) × sheets × MXN rate × (1 +
  `FX_BUFFER`) + the job charge (no utilidad or comisión on it); then IVA
  (`src/lib/pricing/list-price.ts`, `FX_BUFFER` and IVA in
  `pricing-config.ts`). Digital labels add their own job charge the same way
  (`quoteOrder`, `DigitalSettings.fixedMxn` / `minSheets`). A line whose
  labels reach `waiveFixedFromMxn` (MXN before IVA without the charge;
  default 1,500, one for digital and one for laser B/N and color; 0 = off)
  pays no job charge (`src/lib/pricing/job-charge.ts`; quotes report
  `fixedWaived`), and both designers say so under the price ("Sin cargo por
  trabajo desde $1,500" / "Sin cargo por trabajo", `waiver-note.tsx`).
  Near the threshold a pricier option can end up cheaper in total. The job charge
  sits in the line's price, so custom label lines are one per line
  (`KindModule.maxQuantity` 1, no quantity buttons in the cart): more labels
  means "Editar". New lines above the cap are refused; a line saved above it
  before the cap keeps its quantity (paid-line matching compares it exactly)
  and can only go down. The designer's quantity step (`laser-quantity.tsx`) offers
  up to four whole-sheet amounts (`laserSheetPresets`: the minimum, then the
  next of 25/50/100/250)
  with their price and price per label, plus "Otra cantidad" for a label
  count; a picked sheet amount stays the same sheets when the format changes.
  Both designers show no price (price box, print choice, quantity options,
  price pill) and keep "Agregar al carrito" off until a design is uploaded:
  "Sube tu diseño para ver el precio."
  Every customer-facing total shows what it's made of (`PriceLines` in
  `src/components/pricing/price-lines.tsx`): products before IVA, the cargo
  por trabajo when there is one, and IVA. Kinds' `price()` returns
  `PriceParts` (`src/lib/pricing/parts.ts`), which always add up to the total
  in centavos; the cart sums them (`cartTotals().breakdown`).
  **Ready-made designs** ("¿No tienes diseño? Usa uno listo", under the
  laser designer's upload, `ready-design-picker.tsx`): thirteen designs in
  `src/lib/laser/ready-designs.ts` (De / Para, Feliz cumpleaños, Feliz
  Navidad, Gracias por tu compra, Hecho a mano, Frágil, Nombre, Con
  cariño, Día de las madres, Boda, Bautizo, Precio, Lote y caducidad), each a list of text, writing lines and small icon paths laid
  out for any label size (`compose`) and offered only in the formats it
  suits (`formats`; `ready-designs.test.ts` checks every text fits, with
  the real font metrics, and stays 0.08 in from the edge). The picker
  draws SVG thumbnails (`ready-design-svg.ts`); picking one builds a vector
  PDF at the label's exact size in the browser (`ready-design-pdf.ts`,
  standard Helvetica/Times fonts) and loads it like any upload, so the
  cart, review, emails and print files treat it as a customer PDF (file
  "Feliz Navidad (EtiquetaYa).pdf"). A design for other sizes switches the
  format; changing the format redraws it while it suits the new one;
  uploading a file or reopening a line drops the pick. Priced like any
  design.
  Blank-sheet lines store `packSheets` (required on new lines); a line from another
  pack size (or older 250-sheet lines) shows as unavailable.
  The designer never shows ratios. Its "¿Cuántas por hoja?" cards are the
  sheet with the customer's design in every label (`SheetArt`: one SVG, the
  design a single `<symbol>` placed with `<use>`), badged "✓ Cabe perfecto"
  (same shape, 3% tolerance), "La más parecida", "Quedan bordes" or "Se
  recorta" (rules in `src/lib/laser/fit.ts`, copy in `fit-text.ts`); only
  when the shape differs does it ask "Que se vea completo" or "Que llene la
  etiqueta". The preview shows the sheet, or one label enlarged ("Una etiqueta"). A template link for the selected format (PDF from
  `/api/laser/plantilla/<id>`, which also serves `?tipo=png`) sits under the
  cards. `effectiveFit` (`fit.ts`) decides how the design sits: a
  "Cabe perfecto" design (`fitsFormat`: within 3% and filling trims at
  most 1 mm a side, so on big labels a few percent counts as a different
  shape and the customer is asked) fills the label ("cover") with no
  question, so no thin white line shows on two sides, and the line stores
  `fitAuto` ("Ajustada a la etiqueta" in the cart, emails and panel, not
  "Llenar y recortar"); a different shape uses the customer's choice (kept
  across formats, and each card in the picker applies it); a design that
  can't be measured shows whole ("contain"). Editing a line or "Pedir de
  nuevo" keeps the line's stored fit until the design, the format or the
  fit choice changes (`savedFit`), so older lines print as before. Sheets draw a copy of the design shrunk to their on-screen size (`src/lib/design-file/downscale.ts`, measured by `sharp-src.ts`); the digital planilla (`sheet-preview.tsx`) does the same, so small labels keep fine text and barcodes legible. The planilla view zooms (100 % to 400 % in 50 % steps: buttons, Ctrl/⌘ + wheel, pinch) and pans by dragging (`zoomable.tsx`, pure math in `src/lib/configurator/zoom.ts`); the design copy follows the zoom, and a new design, size or shape resets it. The laser designer's "Hoja" view uses the same `Zoomable` (reset by a new design, format, fit or "Medidas"); "Una etiqueta" has no zoom. "Guía de
  tamaños" (also "¿Cómo ajusto mi diseño?" in the fit box) opens a dialog
  (`size-guide-dialog.tsx`, text in `src/lib/laser/size-guide.ts`) that explains the
  label's shape, compares the design and lists every format's size in in, cm
  and px at 300 dpi with its templates. "Medidas" (on by default) draws the
  sheet's and one label's dimensions on the preview. The cart kind is `laser-label`
  (`src/lib/cart/kinds/laser-label.ts`); retired format ids show "Este
  formato ya no está disponible".
- **Emails** (`src/lib/orders/email.ts` shop, `customer-email.ts` customer,
  shared frame and pieces in `email-parts.ts`; pure renderers, `notify.ts`
  gathers the data). The shop's "Nuevo pedido" is a work order: "Abrir en el
  panel", then per custom label line a card with the design thumbnail, the
  print facts and the file links from `printFacts` (`src/lib/print/facts.ts`,
  the same data the admin print block renders), then customer, delivery and
  total; `shopEmailExtras` never blocks the email (no facts: plain lines).
  Customer emails greet by first name, show a horizontal progress bar
  (Recibido → … → Entregado), "¿Qué sigue?" after payment (3 días hábiles,
  ~2 más con envío), design thumbnails on label lines, a contact footer from
  `CONTACT` and `replyTo` = `CONTACT.email`. Thumbnails load from
  `/api/pedidos/[id]/lineas/[posicion]/miniatura?t=<order token>` (the "Ver
  mi pedido" token; paid orders only, 404 otherwise), always as a PNG of at
  most 128 px made with `sharp` (classic Outlook can't show the stored
  WebP). Marking an order "Reembolsado" emails the customer too
  ("Reembolsamos tu pedido" and "5 a 10 días hábiles", no amount since refunds can be partial;
  `sendsEmail("refund")`; a refund marked again doesn't email twice). A refund's email is tracked (status, resend, board badge) only when it has a sent time or an error, so refunds from before refund emails show none (`emailTracked`). The toast after a refund has no undo; removing one from ⋯ warns that the customer was already emailed. Undo events never email. Staff can see every
  email of an order, rendered and unsent, at `/admin/pedidos/[id]/correos`
  ("Vista previa de correos").
- **Print files** (`src/lib/print/`). Each digital-label line of a paid order
  shows "Archivos de impresión" on `/admin/pedidos/[id]`: a planilla PDF and a
  cut file for the shop's Shark SD contour cutter, from staff-only routes
  `/api/admin/pedidos/[id]/lineas/[posicion]/planilla.pdf` and `…/corte.plt`
  (404 for everyone else), plus "Imprime N planillas". They replace the
  Illustrator "AIDCut" plugin and match its files: the PDF is 11 × 17″ in the
  layout's orientation (same `layoutSheet` as the customer's preview and
  the price; it keeps the workbook macro's spacing but centers the
  arrangement in the printable area, so labels stay as far as possible
  from the marks: a dark design next to a mark confused the cutter's
  optical sensor. Ajustes → Planilla → "Espacio libre junto a las marcas"
  (`digital.markClearanceMm`, default 5) leaves out any label whose cut
  comes closer than that to a mark's edge plus half the gap, the widest
  bleed, so it never depends on today's bleed (`leftOutForMarks`; the
  customer sees fewer per planilla and pays for the planillas that takes).
  Among the macro's four options with as many labels, one that comes
  within 10 mm of a mark gives way to one at least 1 mm farther
  (`markGapIn`). Circles and ovals are measured by their curve. A planilla
  is never left empty: a label that fills it keeps its spot (staff get
  `bleedNearMarks`). Checkout freezes the clearance and `layoutVersion: 2`
  in `print_spec`; lines frozen before that, and older lines, get
  `legacyLayout` from `digitalForLine`: packed in the corner with the
  macro's tie and no keep-out, exactly as their files were first made, so
  a planilla printed then still matches a cut file downloaded now, and the
  count stays what was paid) with
  four Ø 5 mm registration marks 10 mm from the edges and a magenta feed
  arrow; artwork is cover-fitted like the preview, PDF/AI designs embedded
  as vector pages, PNG/JPG as images, others get "Colocar diseño
  manualmente" placeholders; the artwork bleeds `digital.bleedMm`
  (Ajustes, default 1 mm, at most half the gap) the same way as laser
  sheets: the design keeps its size and its edge colors are stretched past
  the cut (`bleedPieces`), clipped to the shape grown by the bleed;
  circles and ovals, whose cut is a curve inside the box, fill the ring
  past the cut in thin bands instead (`radialBleedBands`: each band is the
  design enlarged from the center so its cut lands on the band's outer
  edge, so it repeats only the design's last half millimetre at the cut;
  drawn outermost first, each clipped from just inside the cut to its own
  edge, so they stack without hairlines and never show inside the cut; at
  most 8 bands; the design itself is clipped to the cut on top and keeps
  its size).
  **"Ajustar planilla"** (`src/components/admin/planilla-adjust/`, geometry
  in `src/lib/print/planilla-adjust.ts`) lets staff change one digital
  line's space between labels (0 to 25 mm, Ajustes' limit) and bleed (at most half the
  space) with a live preview (one label or the planilla, cuts dashed,
  registration marks); the layout is the customer's with the new gap, so
  labels per planilla and planillas to print can change (shown, with a
  warning when fewer fit). It says how wide the space can go while the same
  labels fit (`maxGapKeeping`, "Usar X mm y sangrado de X/2 mm") and warns
  when a label's bleed comes within 1 mm of a registration mark
  (`bleedNearMarks`, per outline). Each save is a version in
  `print_adjustment` (`gap_mm` set only on planillas; offsets 0), and each
  version has its own planilla and cut file (`planilla.pdf?ajuste=N` +
  `corte.plt?ajuste=N`, both from `planilla-version.ts` so they always
  match). The configurator's staff test files dialog has the same panel
  ("Prueba … ajuste G4 S2"). The `.plt` is HPGL at 40
  units/mm with the plugin's header, `CR;NAME…;SIZE…;COR…;SC1;MN4;MK1;MR1;TB25;16472,10376,400,400;CT1;`
  followed by 1025 spaces (`writePlt` reproduces the shop's example files
  byte for byte); the cutter's frame is the landscape sheet with its origin
  at the top-right mark (`frame.ts`, portrait = turned 90° clockwise).
  Checkout freezes the planilla settings each digital line was priced with
  (`order_line.print_spec`: margins, gap, minimum sheets; `print-spec.ts`), so
  the layout and "Imprime N planillas" match what was paid even after Ajustes
  change; older lines use today's settings and say so. Bleed is always
  today's (`digital.bleedMm`; saved settings from before it get at most half
  their gap). PDF designs use their crop box (TrimBox for new uploads) and /Rotate, JPEGs their EXIF
  turn, as the preview shows them; a design that can't be read answers 503
  instead of a placeholder sheet. Test-domain addresses (`recipients.ts`)
  skip Resend outside production.
  Laser-label lines get one file, "Hoja (PDF)"
  (`/api/admin/pedidos/[id]/lineas/[posicion]/hoja.pdf`, `laser-sheet-pdf.ts`):
  a letter page with the design in every label of the format, fitted like
  the preview ("contain"/"cover"), clipped to the label's corners, no marks
  or cut file (the sheets are die-cut). It asks viewers to print at 100 %
  (`/PrintScaling /None`) and says "Imprime al 100 %". Printers don't
  always land on the die cuts, so staff can correct one line's sheet:
  "Ajustar impresión" (`src/components/admin/sheet-adjust/`) moves the
  whole print right/left and down/up (±5 mm) and adds a bleed (up to 2 mm;
  only half a gap toward a neighbor and none where labels touch, never past
  the paper; in the default layouts every multi-row format's rows touch
  (`gapYIn` 0), so up and down it only reaches the first row's top and the
  last row's bottom; `touchingLabels` decides it from the line's layout (a
  gap under 0.25 mm counts as touching) and the panel says so,
  `touchingLabelsText`: a print that lands high or low is fixed by moving
  it). The clip is the die cut grown by each side's reach
  (`reachOutline` in `outline.ts`, shared by the PDF and the preview): a
  rounded corner keeps its center and grows by its two sides' reach, so it
  follows the curve. The bleed never moves or grows the design: past each cut the
  design reaches, the thin strip right at the cut is stretched over the
  bleed (`bleedPieces`, like Acrobat's "add bleed"); where the design
  already continues past the cut ("cover") the real design shows (only the
  rest of the bleed beyond it is stretched), and where
  it doesn't reach it ("contain") the paper stays white, with a live preview (one label or
  the sheet, the die cuts dashed) drawn from the same geometry as the PDF
  (`src/lib/print/sheet-adjust.ts`). Each save is a new, unchangeable
  version in `print_adjustment` (Original → Ajuste 1 → Ajuste 2…, with an
  optional note, who and when; `adjustments.ts`, `adjustment-actions.ts`),
  listed on the line with a download each (`hoja.pdf?ajuste=N`, whole
  numbers only; saving downloads it through fetch, so an error stays on
  the page; the newest
  is the main button) and the next one starts from the newest. Nothing is
  a shop-wide default: every printer and design differs. The laser
  designer's staff "Archivos de impresión" dialog has the same panel
  (`sheet-adjust-panel.tsx`) to try a correction without an order (file
  "Prueba … ajuste X+0.5 Y-0.25 S0.75.pdf"; kept while the page is open,
  never saved). Each custom line's
  block (`print-files.tsx`) leads with three facts: Imprime (sheets),
  Impresión (Blanco y negro / A color, `LASER_PRINT_TEXT`, with a swatch;
  digital is always color; B/N isn't converted, the file name says "BN")
  and Formato or Material; then "Diseño del cliente" (file name, download)
  beside "Archivos de impresión". Sheets are multiplied by the line's
  quantity, for lines saved before the one-per-line cap ("20 hojas
  (2 × 10)"). Checkout freezes the laser line's format layout and minimum sheets in
  the same `print_spec` (`laserPrintSpecOf`). Both builders share
  `design-art.ts` (embedding, clip, fit, placeholder).
  **Test print files without an order:** staff (client session role) get an
  "Archivos de impresión" button beside "Agregar al carrito" in both
  designers. It opens a confirm dialog (design, measures, sheets, warnings;
  `src/components/print-sample/`, rows from `src/lib/print/sample-facts.ts`),
  then builds the same files in the browser from the form's values, the
  local design file and today's settings (`src/lib/print/sample.ts`, loaded
  on demand for pdf-lib): planilla PDF + `.plt` for digital, the sheet PDF
  for laser, named "Prueba …", shown and downloadable. Nothing is uploaded or
  stored.
- **Search and sharing.** `metadataBase` comes from `src/lib/site-url.ts`
  (production: `VERCEL_PROJECT_PRODUCTION_URL`, so it follows the
  production domain; previews: `VERCEL_URL`). Titles use the template
  "‹page› · EtiquetaYa" (pages set only their own name). Every public page
  has an `opengraph-image.tsx` drawn by `src/lib/og/card.tsx` (`next/og`,
  1200 × 630, in Archivo from `src/lib/og/fonts/` (WOFF, SIL OFL);
  products through `src/lib/og/product.ts`). Vercel Web Analytics and Speed
  Insights are in the root layout (`SiteAnalytics`; they report only on
  Vercel and must be enabled in the project's dashboard). Every address is
  cleaned first (`src/lib/analytics-url.ts`): no query strings (the order
  link's `?t=` token), `/pedido/<id>` as `/pedido`, and `/admin` never
  reported. `robots.ts` lets
  search engines in only when `VERCEL_ENV` is production; `sitemap.ts` lists
  home, both label pages, the Tienda and its products; cart, account, order
  and admin pages are `noindex`.
- **Error monitoring** — Sentry (`@sentry/nextjs`, free plan; org and
  project `etiqueta-ya`). On only where `NEXT_PUBLIC_SENTRY_DSN` is set
  (Vercel Production and Preview), so local dev, tests and CI send nothing;
  the environment comes from Vercel and the release from the commit. Init in
  `src/instrumentation-client.ts`, `src/sentry.server.config.ts`,
  `src/sentry.edge.config.ts` (registered by `src/instrumentation.ts`, which
  exports `onRequestError`), shared options in `src/lib/monitoring/options.ts`;
  `src/app/global-error.tsx` reports root render errors ("Algo salió mal").
  Errors and tracing (10 % of traces in production); no customer data:
  `dataCollection` turns off identity, cookies, bodies, query strings,
  database values and local variables, and `scrub.ts` (on errors, traced
  requests and logs) strips query strings (the `?t=` order token) and the
  Referer, and masks emails and Drizzle's `params: …` in messages. Browser reports go
  through the site's own tunnel (ad blockers). The app's own `console.error`
  / `console.warn` lines (webhook, emails, print files) arrive as Sentry Logs,
  not issues; don't add `captureConsoleIntegration` (Next echoes its own
  request errors to the console and Sentry's Dedupe then drops the real
  report). Source maps upload when `SENTRY_AUTH_TOKEN` is set (Vercel).
  Alerts (set up in Sentry, not in code): "Email on every new issue
  (production)" (new or regressed issues, to the project's members); an
  uptime monitor on production's `/robots.txt` (every 5 minutes, down after 3
  failures; never point it at a page that queries the database: Neon sleeps
  after 5 idle minutes, so that keeps it awake all month and uses up the
  Free plan's 100 CU-hours); and the cron monitor `design-cleanup` (09:00 UTC, 60 minutes'
  margin: Vercel Hobby runs crons anywhere within the hour), which the cleanup route checks in with on real runs (not
  `?dry=1`). Change the cron schedule in both `vercel.ts` and Sentry.
- **Sales dashboard** — `/admin/ventas`, owner only (`requireOwner()`;
  404 for staff and everyone else; in the admin nav and account menu for
  owners). Periods Hoy · Últimos 7 días · Este mes · Mes
  pasado · Este año (`?periodo=`), each vs the span right before it, in
  Monterrey days (`src/lib/sales/periods.ts`). Sales = paid orders by
  `paid_at`, not refunded; refunds = refund events in the range. Pure
  aggregation in `src/lib/sales/aggregate.ts` (totals, before IVA = /1.16,
  day/month series with empty days, by kind with the staff labels, top
  products, delivery split, job charge collected/waived/unknown), queries in
  `report.ts`. "Clientes" and "Lo que piden" come from `insights.ts`
  (pure): orders that share an account or an email (any case) are one
  person, and so are orders that share a guest id when their emails don't
  disagree (`sameGuest`: the id is a shared browser's cookie), so a guest
  who later signed in, or an account that typed two emails, is one person;
  "Regresaron" = a paid order before the period matching by the same rule
  (`returningMatcher` in `report.ts`, distinct keys only, 1,000 ids per
  query), plus the share of sales they brought and the top 5 spenders
  (named by any of their orders' names before an email); custom-label
  choices (digital material, finish, shape, top 5 sizes; laser format, B/N
  vs color) are weighted by labels (laser: printed, whole sheets and the
  frozen minimum, `laserLabelsPrinted`), `pedidos` counting distinct
  orders. UI in `src/components/admin/sales/`: stat tiles with numbers
  that count up (`CountUp`, 400 ms), the shadcn `chart` (Recharts 3) with
  this period as blue columns and the previous as a dashed gray line on one
  axis (`--chart-1` / `--chart-2`, validated for contrast and color vision;
  "Ver tabla" shows the same data), ranked bars and thin split bars whose
  widths animate; cards rise in (`.sales-rise`, 300 ms, 40 ms stagger). All
  motion is under ~500 ms, ease-out, and off with reduced motion. Checkout
  records each custom line's job charge in `order_line.fixed_centavos`
  (0 = waived; null for catalog lines and older lines, shown as "sin dato").
- **Admin settings** — `/admin/ajustes` (owner edits, staff view). Utilidad/comisión for digital and laser, the per-job charges, the amount from which they are waived and minimum sheets (digital, laser), the laser sheet costs (bw, color), one section per Tienda product with its own utilidad, comisión and cost (today only the blank sheets: `tienda.hojasLaser` with cost per sheet and pack size; versions saved with the old flat Tienda fields are read into it, and `storedSettings` still writes those flat fields next to `hojasLaser` so an Instant Rollback to a build from before the split keeps the sheet prices; drop them once that rollback is no longer possible), the digital planilla margins and gap, each laser format's margins and gaps, and who gets the new-order email (Avisos; empty = `ORDER_NOTIFY_EMAIL`, comma-separated) live in the append-only `settings_version` table (newest row in use; unique `base_version` rejects stale saves; restore copies an old row but keeps today's Avisos list and today's values for fields the old row predates; the shop email reads the list strictly and makes the webhook retry if it can't). `getSettings()` (`src/lib/settings/server.ts`) reads it once per request; the public pages (home, Tienda, products, both designers, cart) use `getPublicSettings()`, which in production caches the stored row (6 hours, tag `settings`, cleared by `updateTag` on every save or restore attempt, and again 10 s later for a visit that read the old row meanwhile) so visits don't wake Neon; a row changed by hand in SQL shows there only once that expires. Previews and local dev never cache. Whatever those pages pass to client components is readable in the browser, so `getPublicSettings()` returns only `digital`, `laser` and `tienda` (`publicSettingsOf` in `src/lib/settings/public.ts`; never the Avisos, Envío or Facturación sections), with the laser and blank-sheet costs already turned into sale prices and their utilidad and comisión at 0, so prices come out the same (`saleUsd` rounds them to 4 decimals for everyone, checkout included, so they don't give the cost away exactly; local dev with `ENV=local` keeps the real costs for the breakdown). `digital` still carries its utilidad and comisión, and its costs are in the page's code (`pricing-config.ts`): its live price is computed in the browser. Defaults in `src/lib/settings/schema.ts` fill any field a stored version lacks. Pricing functions take the settings section as an argument and `PriceContext` carries `settings`; checkout re-prices with the current settings (a cart open while the owner saves may show a different total than checkout charges, same as the exchange rate), and checkout refuses to charge (`error: "server"`) if the settings can't be read (`getSettingsStrict()`; pages use the lenient `getSettings()`).
- **Blank laser sheets** (`/hojas-laser`) are sold in packs ("Paquete de 100
  hojas", `sellingUnitOf`) at the same price per sheet in every format: Tienda
  settings `hojasLaser.sheetUsd` × `hojasLaser.packSheets` with the sheets' own utilidad and comisión (`variantCost`), converted by `variantPriceMxn`.
  Cart descriptions (`describe(config, settings)`) read pack sizes and
  minimums from the settings.
- The end-to-end specs `e2e/design-editing.spec.ts` and `e2e/laser.spec.ts` really upload to the staging
  Blob store, so they run locally and in the weekly Staging tests, not in
  the push CI (`noStaging`).
- **Checkout and orders** (`src/lib/orders/`, `src/lib/stripe/`, `/pedido/[id]`,
  `/api/stripe/webhook`). "Ir a pagar" on `/carrito` calls `startCheckout`, which
  re-validates and re-prices the priced lines (unpriced ones stay in the cart),
  writes `order` + `order_line` (`src/lib/db/order-schema.ts`; amounts in
  centavos, IVA included) and creates a Checkout Session with
  `ui_mode: "form"`: Stripe's payment form embedded in `/carrito` as a
  payment step (`src/components/cart/payment-step.tsx`,
  `@stripe/react-stripe-js/checkout` `CheckoutFormProvider` +
  `CheckoutForm`; cards only; `return_url` is `/pedido/[id]`). Card data
  goes from the browser to Stripe and never through our servers; the cart
  and the payment step say so (`CardSafetyNote`: "EtiquetaYa nunca los ve
  ni los guarda"), and so does the home FAQ. The form type is marked beta in
  the Stripe.js types (works on this account, test mode). Two paths move orders `pending` → `paid` / `canceled`
  (`awaiting_payment` exists for delayed payment methods, which aren't
  enabled), both through `handleCheckoutEvent` with the same effects: the
  webhook, and `/pedido/[id]` itself, which for the browser that placed a
  `pending` order fetches its Checkout Session from Stripe and applies it
  (`confirmWithStripe`, `src/lib/orders/confirm.ts`), so customers who return
  are confirmed even when the webhook is slow or broken. The webhook still
  covers customers who never come back and expired sessions. Each transition
  only applies from the expected status, so whichever comes second does
  nothing. The page never retries emails; the webhook does, but answers 500
  for an order paid under a minute ago with no shop email yet (the page may
  still be sending it), so Stripe redelivers later instead of sending twice.
  Every verified checkout webhook sets `order.stripe_webhook_at`; the admin
  order page warns ("Stripe no avisó de este pago") when an order has been
  paid over 10 minutes without one, meaning the webhook isn't reaching the
  site. While a return stays unconfirmed, `/pedido/[id]` explains it after a
  minute with the contact links, saying "No vuelvas a pagar" only when Stripe
  reports the session complete. Orders above `MAX_CHECKOUT_CENTAVOS` ($999,999.99, Stripe's maximum) can't be paid online: the cart shows a contact notice instead of "Pagar" and `startCheckout` returns `too-large`. On paid it removes the lines from a signed-in cart
  (guests: on `/pedido/<id>`) and emails the shop through Resend; if that
  email fails (missing env or a Resend error) the webhook answers 500 so Stripe
  retries (for up to ~3 days) until it is sent. Staff
  (`role` staff/owner) can download design files used by paid (or
  payment-in-progress) orders. Two concurrent deliveries of the same event can
  rarely send the shop email twice; accepted.

  Pickup is at the branch in `PICKUP_PLACE` (`src/lib/pickup.ts`, no
  imports so `label-kinds.ts` can use it too: address, colonia, Google Maps
  link, hours), shown with "Cómo llegar" by
  `PickupPlace` (`src/components/site/pickup-place.tsx`) when "Recoger" is
  picked in the cart, in the payment step, on `/pedido/[id]` (and its
  "listo" status), in the footer, and in the customer emails (the
  confirmation's Entrega, and the "listo para recoger" email's box).
  Delivery: the cart's "Entrega" picker (pickup in Monterrey, free; or
  shipping anywhere in Mexico) is kept in localStorage
  (`etiquetaya:delivery:v1`); the address and the shipping price come in
  the payment form ("Se calcula con tu dirección al pagar", cart total
  "Total sin envío"). **Shipping quotes** come live from **Envia.com**
  (`src/lib/shipping/`): `packages.ts` estimates the order's boxes from its
  lines (weights per product and three boxes, chica / tabloide / grande,
  in Ajustes → Envío; digital labels need the tabloid box, printers the
  large; past the large box's limit, several large boxes); `envia.ts`
  turns postal codes into city/state (geocodes.envia.com, no token) and
  asks each allowed carrier (only Estafeta today, `SHIPPING_CARRIERS`) in
  parallel (`ENVIA_API_TOKEN`; api.envia.com in production, the sandbox
  api-test.envia.com elsewhere); `choices.ts` keeps door deliveries only
  (`dropOff` 0, plus 1 "we take it to a branch" when
  `envio.branchDropOff`) and offers "Envío estándar" (cheapest) and "Envío
  express" (cheapest next-day, only when Estándar is slower), each quote +
  `envio.extraMxn` rounded up to whole pesos, IVA included, with the
  carrier's calendar-day estimate. `quoteShipping` (`server.ts`) caches
  rates 10 minutes per route and boxes (not empty answers). **There is no
  fallback price**: without `ENVIA_API_TOKEN`, when Envia fails or no
  carrier quotes the route, it's `unavailable` and the payment step shows
  "No pudimos calcular el envío en este momento…" (pickup still works); an
  unknown postal code is its own error; nothing to ship (software only) is
  free. The session starts with no shipping option (Stripe requires the
  address first), and the payment step only confirms once the current
  address is quoted. Stripe's form shows nothing while options update, so
  the payment step shows a "Calculando envío para tu dirección…" pill
  (fixed at the bottom) and its summary card ("Método de envío",
  "Calculando…") follows the option selected in the form
  (`checkout.shipping.shippingOption`, the session state from
  `useCheckoutForm`), with the total including it. When the customer
  completes an address (and on each change), `CheckoutForm`'s `onChange`
  calls `runServerUpdate` → the `quoteCheckoutShipping` action
  (`src/lib/orders/shipping-actions.ts`; only the buyer, only a pending
  shipping order), which quotes that order's lines to the address's postal
  code, records the offer in `order.shipping_offers` (newest 20) and then
  replaces the session's `shipping_options`. Offers are appended in one
  SQL statement (`addShippingOffer`, each with an id) and only the newest
  may set Stripe's options: an older quote that finishes late steps aside,
  and puts the newest back if it overwrote it. Choices that would push the
  order past `MAX_CHECKOUT_CENTAVOS` are dropped (none left: the
  large-order message). Pressing pay while a quote runs waits for it; with
  no quote, the payment is refused and, since Stripe's pay button can't be
  told "not now", the Stripe checkout restarts on the same session (the
  customer re-enters their details; "no se hizo ningún cargo"). On payment,
  `handleCheckoutEvent` checks the charge with `paidShipping`
  (`paid-shipping.ts`): products as created + the shipping Stripe charged,
  which must be an amount quoted for the postal code Stripe collected;
  a charge whose products don't add up stays unpaid ("amount mismatch"),
  but one whose shipping matches no quote for that address is **paid with
  `order.shipping_issue`**, a red warning on the admin order page (money
  taken never leaves an order pending). It then sets `shipping_centavos`, `total_centavos`,
  `shipping_postal_code` and freezes the matching choice, carrier, quote,
  extra and boxes in `order.shipping_quote`, shown on the admin order page
  ("Estafeta · Estafeta Terrestre · Estándar, ~5 días", cost, boxes) so
  staff know what to buy. Orders created before offers keep the old check
  (charged = created total). `order.total_centavos` includes
  `shipping_centavos`; the price breakdown shows it as "Envío" (before IVA, `partsWithShipping`). The address
  Stripe collected is saved on payment (`order.shipping_address`, by
  `handleCheckoutEvent`, so the webhook and the order page both do it); a CP
  that differs from the quoted `shipping_postal_code` is flagged on the admin
  order page. Shipping orders show "Enviado" instead of "Listo para recoger"
  (`stageLabel`); "Marcar como enviado" asks for carrier and tracking
  (optional, stored with the stage move) for the customer email and order
  page, which also get a "Rastrear envío" link (`customerTrackingUrl`: the
  order's Envia label with that number, else Envia's tracking page for the
  number when the carrier is one Envia tracks (Estafeta); a carrier typed
  by hand gets no link; `orderTrackingUrl` in `label.ts`). Board cards show "Envío · CP"
  or "Recoger".

  **Shipping labels (guías)** through Envia, on the admin order page's
  Entrega card (`src/components/admin/shipment-label.tsx`, actions in
  `src/lib/orders/shipment-actions.ts`, staff only): "Generar guía" buys the
  label with the frozen quote's carrier, service and boxes
  (`/ship/generate/`, 4 × 6 in PDF, `LABEL_PRINT`), the sender from Ajustes →
  Envío → "Dirección de origen" (`envio.origin`: name, company, phone,
  email, street, number, colonia, references; city and state from the
  origin CP; the button stays off until name, phone, street, number and
  colonia are set, `originMissing`) and the customer's Stripe address
  (`splitStreet` takes the number off line 1, "S/N" when there's none;
  `mxPhone` keeps 10 digits). Labels live in `order_shipment`
  (`src/lib/db/shipment-schema.ts`, `src/lib/shipping/shipments.ts`): the
  row is claimed as "creating" before Envia is asked, and a unique partial
  index allows one live label per order, so a double click never buys two.
  Both postal codes are looked up before the slot is taken (a failed lookup
  buys nothing). Only an explicit Envia refusal (4xx or its error message;
  `EnviaError`) frees the slot; a 5xx, a timeout or an unreadable answer is
  an unknown result and leaves it "creating": "Generando guía…" for the
  first minute (`STUCK_AFTER_MS`), then a warning and "Descartar e intentar
  de nuevo" (check Envia's panel first; it refuses while younger than a
  minute). If a purchase finishes after its record was discarded, staff get
  its tracking number and are told to cancel it in Envia. With a
  label: "Imprimir guía (4 × 6)", "Rastrear" (`trackingUrl`: Envia's
  production link as is; the sandbox's test.envia.com doesn't exist, so
  dev.envia.com/es-MX/tracking), "Programar en Recolecciones"
  (or the booked pickup) and "Cancelar guía" (confirm; `/ship/cancel/`,
  Envia refunds its balance (it may report 0 once a pickup is booked);
  canceled labels stay listed and a new one can be made; the dialog warns
  when a pickup is booked, which Envia keeps: adjust it in its panel). **Recolecciones**
  (`/admin/recolecciones`, staff, in the Panel nav;
  `src/components/admin/pickups/pickup-planner.tsx`): "Guías por recoger" lists
  the live labels of orders in Nuevo or En producción (not yet "Enviado")
  without a pickup, or whose booked day passed ("Recolección vencida", the
  carrier didn't come; they can be booked again) (all selected), with a day, one of the next two business days in
  Monterrey (`pickupDays`: Estafeta's limit; weekends and federal holidays,
  `isMxHoliday`, skipped; worked out again in the browser and checked on
  the server), and an hour window; "Programar recolección" books one pickup per carrier
  with all the selected tracking numbers (`scheduleLabelsPickup`,
  `/ship/pickup/`) and records it on each label; "Recolecciones programadas" groups the
  upcoming ones by day with their confirmation. **Only Estafeta** is
  offered (`SHIPPING_CARRIERS`), so pickups are one truck; versions saved
  with other carriers read as Estafeta, and adding one back to the list
  brings back the checkboxes in Ajustes. Shipping orders never reach "Enviado" with one click (`needsReason` in
  `manual-move.ts`, shared by the server, the board and the order page):
  with a guía Estafeta's scans move them; without one the board card says
  "Genera la guía para enviarlo" and the status card "Genera la guía en
  Envío" with "Ir a Envío"; by hand only from ⋯ with a reason ("Lo enviamos por otra
  paquetería" and "La paquetería no escaneó el paquete" add Paquetería and
  Número de guía, filled in from the quote or label; the other reasons name
  no carrier). A shipping order sent by hand without a guía is delivered with
  the normal button.
  **Estafeta moves the order** (`src/lib/shipping/tracking.ts`, pure; DB
  in `tracking-server.ts`): Envia's tracking webhook (type 3,
  `tracking.simple`) posts each scan to `/api/envia/webhook`, which
  checks `X-Webhook-Signature` (HMAC-SHA256 of `timestamp.event.body` with
  `ENVIA_WEBHOOK_SECRET`; 401 otherwise, 503 without it), finds the label
  by Envia's shipment id or tracking number, moves the order through the
  same guarded `moveStage` (as "Estafeta (automático)", `order_event.source`
  "estafeta") and answers 200; emails and the invoice follow in `after()`.
  Each scan is stored first in `shipment_event` (id = `X-Webhook-Id` +
  `X-Webhook-Timestamp`: Envia repeats the id for the same status at
  another hub, the timestamp stays on retries) and applied only if it never
  was: the move marks it `processed_at` in the same statement, so a repeat
  never moves an order staff moved back, and a failure in between is
  applied on the retry. Timestamps in seconds are read too. "Carrier has it" statuses (Picked Up, Shipped, Out for Delivery,
  attempts, Delayed…) take Nuevo / En producción to Enviado; Delivered
  takes any of them to Entregado; problems (Lost, Returned, Damaged,
  Address error, Undeliverable, Rejected, Canceled…) move nothing and warn
  ("Estafeta reporta…" in Avisos, "Revisar envío" on the board), as does
  an order in Enviado with no scan for 5 days. Never backwards; only the
  live label counts, and a status acts once per label from any source
  (webhook, sync, simulation), so a repeat never moves an order staff moved
  back; if staff move the order at that same moment the scan is retried.
  Envia's zone-less times are Mexico City (`enviaTime`). No shipping order
  reaches "Enviado" with one click (`needsReason`; the board's
  `dropAction(..., shipping)` blocks the drop into Enviado for every
  shipping order; `advanceOrder` refuses with "automatic"), and with a guía
  neither "Entregado": the status card says
  "Automático: pasa a … cuando Estafeta escanee el paquete" with the latest
  scan and "Sincronizar con Estafeta" (`syncTracking`: Envia's
  `/ship/generaltrack/`, applied like a scan), and ⋯ → "Marcar como … a
  mano…" asks for a reason (`advanceOrderManually`, `manual-move.ts`,
  stored in `order_event.note`, shown in the timeline). Pickups stay manual. Setup: add the webhook in Envia's
  panel (Configuración → Desarrolladores → Webhooks, URL
  `https://<domain>/api/envia/webhook`, type "v2 of on shipment status
  update") and put its signing secret in Vercel as `ENVIA_WEBHOOK_SECRET`
  (Production). Staging is behind Vercel's login, so Envia can't reach it;
  to try it there (and locally) the tracking card has "Simular escaneo
  (solo pruebas)" (`simulateScan`, `SIMULATED_SCANS`): the same rules,
  move, emails and invoice as a webhook scan, minus the signature; never in
  production (`canSimulateScans`, checked by the server too). The signature
  check lives in `tracking-signature.ts` (node:crypto; `tracking.ts` is
  also used in the browser).
  `shipment-actions.db.test.ts` runs the whole flow against Envia's sandbox
  (local and the weekly Staging tests).

  Env: `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (test keys in
  Preview/Development; Production stays empty until the company's live keys),
  `STRIPE_WEBHOOK_SECRET` (local: printed by
  `stripe listen --forward-to localhost:3000/api/stripe/webhook`),
  `RESEND_API_KEY`, `ORDER_NOTIFY_EMAIL`, `ORDER_FROM_EMAIL` (defaults to
  `onboarding@resend.dev`). Locally, use the test secret key (`sk_test_…`,
  revealed under Developers → API keys); the app doesn't check which kind of key
  it gets. When `STRIPE_SECRET_KEY` is unset (Production until the live keys),
  `/carrito` shows a disabled "Finalizar compra · Próximamente" instead of
  "Pagar". Preview deployments have no Stripe webhook endpoint, so orders
  created there stay `pending`; test the full flow locally with `stripe listen`.
  The payment form needs `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` too; checkout
  is only on when both keys are set. When resending a missed event with
  `stripe events resend`, resend the `checkout.session.completed` one (other
  event types are ignored). Moving to the company's Stripe account: new keys, a
  webhook endpoint for `https://<domain>/api/stripe/webhook` (events
  `checkout.session.completed`, `.async_payment_succeeded`,
  `.async_payment_failed`, `.expired`), and in live mode Settings → Business →
  Customer emails → "Successful payments" on (the customer receipt).

- **Invoicing (CFDI 4.0)** through **Facturapi** (`src/lib/invoicing/`,
  REST with `fetch` in `facturapi.ts`; `FACTURAPI_KEY`: `sk_test_…` makes
  practice invoices with no fiscal validity, `sk_live_…` real ones; without
  it every invoicing screen hides). Customers give their **datos de
  facturación** (RFC, name as in the constancia without "S.A. de C.V.",
  fiscal CP, régimen, uso del CFDI, optional email; rules in `billing.ts`,
  catalogs and which uses each régimen takes in `catalogs.ts`) in
  `/cuenta/facturacion` ("Datos de facturación", table `billing_profile`; the account menu links
  it only where `FACTURAPI_KEY` is set, through the build-time flag
  `NEXT_PUBLIC_INVOICING` in `next.config.ts`) or per order on
  `/pedido/[id]` ("Necesito factura", also from the email's `?t=` link),
  until the month the order was delivered in closes (Monterrey;
  `invoiceRequestOpen`, checked by `requestOrderInvoice` too): its sales
  then go in the factura global, and the card says to write instead.
  "Subir constancia" reads the SAT's Constancia de Situación Fiscal in the
  browser (pdf.js text laid out by `constancia-text.ts`, parsed by
  `constancia.ts`; the file is never uploaded) and fills the form; several
  régimenes → the customer picks one. Saving creates the customer in
  Facturapi and asks the SAT (`/customers/{id}/tax-info-validation`, works
  in test mode too: made-up RFCs are refused). Checkout copies a signed-in
  customer's profile to `order.billing`. **Invoices are stamped on
  delivery**: "Marcar como entregado" (`admin-actions.ts`, in `after()`,
  15 s later, once the undo toast is gone, and only if it's still
  delivered) issues the order's own invoice when it has billing data,
  stamped with the order's own snapshot inline (not the saved Facturapi
  customer, which may have changed since) (`issue.ts`:
  lines with the SAT keys from Ajustes → Facturación (`items.ts`; refused if
  they don't add up to what was charged), payment form 04/28 from Stripe's
  card funding, PUE) and emails the customer the PDF and XML (`email.ts`,
  Resend attachments). Table `invoice`: the row is claimed ("creating")
  before Facturapi is asked and its id is the idempotency key and external
  id, so a retry never stamps twice and a lost answer is found again;
  refusals are kept as "failed" with the reason (Facturapi's "key in use"
  while the first request is still stamping counts as unknown, never a
  refusal); unique indexes allow one
  live invoice per order and one live global per month. **Factura global**
  (público en general, XAXX010101000, `global` month): every order
  delivered in a month (Monterrey, `period.ts`) without billing data or its
  own invoice, one ticket each (01010101/ACT), payment form of the most
  money; its orders in `invoice_order` (a retry stamps exactly those; a
  claim left with no orders is dropped, never stamped). Staff issue it by hand on `/admin/facturacion` once the month is over
  (no cron: someone chooses to); every admin page shows a warning
  (`pending-banner.tsx`, `pending.ts`, one query `pendingInvoicing`) for each
  closed month whose global is missing ("El SAT la pide en las 24 horas
  siguientes al cierre") and for delivered orders with billing data still
  without their invoice. Only from Ajustes → Facturación → "El panel la
  emite desde" (empty = off; earlier months stay with the accountant, so no
  sale is declared twice). An order in a global can't get its own invoice
  (customers are told to write); one left out (it had billing data) always
  can, even after the global is out. Staff: the order
  page's "Factura" card (in Pago: billing data, folio/UUID, PDF/XML,
  Enviar/Reenviar, Cancelar with motive 02/03 (big or old invoices wait for
  the customer's acceptance: "Revisar cancelación"), Reintentar a stuck
  one, "Generar factura", "Mandar a la global"); `/admin/facturacion`
  (staff, Panel nav): a year switcher and that year's 12 months in
  a grid, each marked (▲ something to do, ✓ all invoiced, en curso,
  contador, sin ventas; months to come can't be picked); for
  the chosen month the factura global card (a status badge and its one
  action: emit/retry by hand, or its PDF/XML), four cards (Facturas
  propias, En la global, Por facturar, Con problema) that filter the
  orders table, and each order's state with its own invoice's PDF/XML or
  "Revisar factura" (the order page's Factura card); states and marks are pure in
  `month-view.ts` (`invoiceStateOf`, `monthMark`, `globalStateOf`).
  "Descargar facturas" gives the month's valid invoices (by
  `invoice.month`, own and global) in one ZIP: PDF y XML, solo PDF or solo
  XML (`/api/admin/facturacion/[mes]/facturas.zip?tipo=todo|pdf|xml`,
  staff only, fflate, 4 Facturapi downloads at a time).
  Files: `/api/facturas/[id]/factura.pdf|xml` (staff any; customers their
  order's own, by browser or `?t=`; 404 otherwise). Refunds don't cancel
  invoices automatically (the card warns). Tests: `issue.db.test.ts` and
  `e2e/invoicing.spec.ts` run against Facturapi's test mode (local and the
  weekly Staging tests).
- **Admin panel** (`/admin/pedidos`: one header with search and tabs — "En curso" is a board
  of open orders (Nuevo, En producción, Listo / Enviado; oldest first,
  age badges from `src/lib/orders/board.ts`, a next-step button with undo;
  cards also drag to the next column, same as the button, or back to the
  previous one, same as "Regresar" but with an undo that moves it forward
  again without an email (`redoOrder`), never two columns away: `dropAction`;
  native HTML5 drag, only with a fine pointer so phones don't drag; on
  phones a "Nuevo · Producción · Listo" switch with counts shows one column
  at a time, `BoardColumnSwitch`),
  "Entregados" and "Reembolsados" are lists (`?etapa=`), and a search lists
  matches across all stages; plus
  `/admin/pedidos/[id]` detail, actions, history) for `role` staff/owner;
  the detail page leads with a summary (stage, delivery, sheets, guía and
  factura chips, and every warning in one "Avisos" list, from the pure
  `orderOverview()` in `src/lib/orders/overview.ts`), then numbered
  sections in work order: 1 Impresión (custom lines with their print block,
  then "Del inventario"), 2 Envío, 3 Pago y factura, 4 Cliente; a section
  header shows its status only when it needs attention (the chips say the
  rest; each fact once), the chips and Facturación share `StatusBadge`
  (`src/components/admin/status-badge.tsx`), small labels are sentence case,
  and secondary actions are the plain small outline button
  (`src/components/admin/order/`), with status and timeline beside them;
  everyone else gets 404. The admin has its own slim header (the brand
  marked "Panel", "Ver tienda" (icon only on phones), account menu, theme;
  `src/components/admin/admin-header.tsx`), rendered by the admin layout
  only after `requireStaff()`; its `data-admin-header` hides the store's
  header and footer (`body:has(...)` in `globals.css`), so a 404 for anyone
  else who opens an /admin link keeps the store's header and footer.
  `scripts/dev/admin-audit.mts` (detector: the newest installed Impeccable,
  or `IMPECCABLE_BIN`) seeds orders in staging, opens
  every admin page as an owner at 1440 and 390 px (`--dark` for dark
  mode), saves screenshots and Impeccable's detector findings, and deletes
  the rows (local, with `pnpm dev` running). Every `/admin` page shares one menu
  (`src/components/admin/nav/admin-nav.tsx`, in the admin layout, like
  `/cuenta`'s: a sticky column beside the content from `xl` (laptops keep their width for the board), a sideways
  scrolling row of pills below it that keeps the current one in view; the
  admin is `max-w-7xl` so the board fits beside it): "Panel" (Pedidos,
  Recolecciones, Facturación, Ajustes) for staff, then "Dueño" (Ventas,
  Usuarios) for owners;
  the account menu repeats the same groups under "Tu cuenta", "Panel" and
  "Dueño", and pages don't link to each other otherwise. Roles are changed by
  owners at `/admin/usuarios` (search, Todos / Personal y dueños / Clientes,
  50 per page; a menu per user with a confirm step; `changeUserRole` in
  `src/lib/admin/user-actions.ts` updates only from the role the owner saw).
  Owners can't change their own role (`roleChangeRefusal`), so one owner
  always remains. `getStaff()` reads the role from the database once per
  request (not the session cookie, cached 5 minutes), so a change applies on
  the user's next page. Client-side role checks (the account menu's Panel and Dueño links, the designers' "Archivos de impresión" button) follow the session cookie, so after a demotion they can show for up to 5 minutes; accepted, since the pages behind them 404 and the test print files only use the person's own design. `changeUserRole` is one SQL statement that locks both users' rows and re-checks that the actor is still an owner, so two owners demoting each other at once leave one owner. The
  first owner still comes from `pnpm auth:set-role <email> owner`. `order.stage`
  (`new → in_production → ready → delivered`, plus `refunded`) is separate
  from the payment `status`; every change is one guarded SQL statement that
  also writes `order_event`. Customer emails per stage (and a confirmation
  after payment) go out after the change, best effort; failures are stored on
  the event and can be resent from the panel. With `onboarding@resend.dev`
  they only reach the Resend account's own address until a domain is
  verified. The emails' "Ver mi pedido" link carries `?t=<token>`, an HMAC of
  the order id with `BETTER_AUTH_SECRET` (`src/lib/orders/order-token.ts`), so
  it opens `/pedido/[id]` on any device (paid orders only); rotating that
  secret breaks links in emails already sent. Emails sent from the panel link
  to `BETTER_AUTH_URL` in Production (the request's origin elsewhere).
  Status changes happen in the status card: one button for the next step, an
  undo toast right after, and a ⋯ menu to go back or mark a refund. The
  undo toast (`stage-toast.tsx`) lasts 10 s, paused while hovered, focused
  or the tab is hidden, but never past 12 s (a delivered order's invoice is
  stamped 15 s after the server's answer), and fades out in 150 ms; the
  server also refuses undoing a delivery whose invoice is stamped or
  stamping (reason "invoiced": "cancélala antes de regresarlo"). Under
  reduced motion, dialogs, menus, selects and the toast fade without sliding
  or zooming, and the sheet only fades (`globals.css`);
  on admin pages, links to a section on the same page scroll there
  smoothly (`SmoothAnchors` in the admin layout, `scrollIntoView`; instant
  under reduced motion). Never a page-wide `scroll-behavior: smooth`: it
  breaks the board's drag and drop.
  `/cuenta` is a layout (`src/app/cuenta/layout.tsx`: who's signed in, and
  a section menu, a column on wide screens and pills on phones,
  `src/components/account/account-nav.tsx`) with one page per section:
  "Mis pedidos" (`/cuenta`, compact rows with the first product's picture,
  10 per page, `?pagina=`, numbered pages (`orders-pagination.tsx`: shadcn's `pagination` layout with
  next/link links); newest first; past the last
  page goes to the last) and "Datos de facturación"
  (`/cuenta/facturacion`, only when invoicing is configured); the account
  menu links both. "Mis pedidos" lists the
  account's paid and in-progress orders (`listOrdersForUser`); pending and
  canceled checkouts stay hidden. "Mis diseños" (`/cuenta/disenos`, in the
  account nav, the account menu and the footer) lists the designs of the
  account's paid custom-label orders, one per design file, newest first,
  with its options, last order and "Pedido N veces", and "Pedir de nuevo"
  on the newest line (`listDesignsForUser` in `server.ts` groups in SQL:
  each design's newest line and its distinct orders, shaped by the pure
  `myDesignsFrom` in `my-designs.ts`; older inline designs are left out). On `/pedido/[id]`, until the order is ready, "Listo para recoger"
  / "Sale de Monterrey" and "Llega a tu domicilio" give expected dates
  (`estimate.ts`: 3 business days after payment in Monterrey, weekends and
  `isMxHoliday` skipped; shipping adds the quote's calendar days, or 2
  business days without them, landing on a business day; once the ready
  date has passed and it isn't ready, "Está tardando un poco más de lo
  previsto…" instead of a past date), and once shipped the "Enviado" step
  lists the live label's carrier scans, newest first: only the package
  moving (`isCustomerScan` in `tracking.ts`: picked up, in transit, out
  for delivery, delivered); problems stay with staff (`orderScans` in
  `tracking-server.ts`, `CarrierScans`). "Pedir de nuevo" (on each product of `/pedido/[id]`, and on each "Mis
  pedidos" row; only for whoever placed the order) reopens a custom label in
  the configurator with the same options and design
  (`/etiquetas-para-productos?pedido=<id>&linea=<n>`, or `/etiquetas-en-hoja?pedido=<id>&linea=<n>`
  for laser labels, loaded by `getReorderLine`), where the customer can change it and add it to the cart
  as a new line; catalog products open their page on the same variant
  (`src/lib/orders/reorder.ts`). Signing in
  moves a guest's orders and their design files to the account
  (`claimGuestOrders`). DB-level tests: `pnpm test:db` (local, against staging via
  `.env.local`; `*.db.test.ts`, excluded from `pnpm test` and CI). Deleting a
  user keeps their design files (owner set to null) so paid orders keep their
  artwork. The e2e spec `e2e/admin.spec.ts` seeds and deletes its own rows in
  staging (`e2e/fixtures/db.ts`), so it runs locally and in the weekly
  Staging tests.

**Accessibility** (`e2e/a11y.spec.ts`, runs in CI): axe
(`@axe-core/playwright`, WCAG 2.1 AA + best practices) on home, Tienda, a
product, the cart (empty and with a line) and both designers with a design
loaded plus their "Revisa tu diseño" (also at phone width, review
scrolled so its pinned footer is over the content), in light and dark, with reduced
motion (the `.reveal` scroll fades would otherwise be read mid-fade) and
once the dialog is opaque. Any violation fails. `.reveal` finishes at
`entry 40%` so a card taller than a phone screen is never read faded. The
designers' upload input is labeled ("Sube tu diseño"); the zoom level's
name includes its visible percentage.

**Staging tests** (`.github/workflows/staging-tests.yml`): the tests the
push CI skips (`pnpm test:db` and the e2e specs gated by `noStaging` in
`e2e/fixtures/env.ts`) run in GitHub Actions on Mondays 12:00 UTC and by
hand (Actions → Staging tests → Run workflow), with `E2E_STAGING=1` and
staging/test secrets, all named `STAGING_*` (Settings → Secrets and
variables → Actions; never production: Stripe and Facturapi keys must have
their test prefixes). It migrates staging first (`pnpm db:migrate`), then
runs the DB tests and the e2e suite one spec at a time (the settings spec
changes staging's prices while it runs). A missing secret fails the run
instead of skipping everything; GitHub emails on failure and keeps the
Playwright report as an artifact. A local run against staging at the same
moment can still collide with it. New staging-only specs skip with
`noStaging`, not `process.env.CI`.

Before considering a change done, run `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, and `pnpm build` (plus `pnpm test:e2e` when UI flows change) — this mirrors what CI (`.github/workflows/ci.yml`) checks on every push/PR to `main`.

## Development workflow

When implementing a change the user asked for, follow
[`.claude/skills/shipping-changes/SKILL.md`](./.claude/skills/shipping-changes/SKILL.md)
— it's the single source of truth for the diff → review → `/code-review` →
commit/push sequence; don't restate or summarize its steps elsewhere.

## How shadcn/ui works here (read this before using any UI component)

shadcn/ui is **not** a component library you `import` from `node_modules`.
There is no package that ships a `<Dialog>` or `<Select>` at runtime. Instead,
the `shadcn` CLI reads the registry and **copies that component's source code
directly into this repo**, under `src/components/ui/`, wired to this
project's style (`base-nova`), base color, and `@base-ui/react` primitives as
configured in `components.json`. Once copied, that file is yours — it's
ordinary project source, not a dependency.

**The workflow, every time the app/website needs a UI piece shadcn offers:**

1. **Check first** whether it's already vendored: look in `src/components/ui/`
   (e.g. `button.tsx`, `dropdown-menu.tsx` already exist). If it's there, skip
   straight to step 3.
2. **If it isn't vendored yet, install it into the repo before using it:**
   ```bash
   pnpm dlx shadcn@latest add <component>   # e.g. dialog, select, input, card
   ```
   This writes `src/components/ui/<component>.tsx` (plus any dependent
   components/utilities it needs) and adds any new npm packages it requires.
   Always use `@latest` here so what lands in the repo matches the current
   registry/`@base-ui/react` API — don't hand-write a `src/components/ui/*`
   file from memory or by pasting an example off the docs site; versions
   drift and the props/`data-*` attributes won't match what's installed.
3. **Only then** import it from the local path and use it in app code:
   ```tsx
   import {
     Dialog,
     DialogContent,
     DialogTrigger,
   } from "@/components/ui/dialog";
   ```
   Never reach for a component that hasn't been installed — install, then use.
4. **Updating** an already-vendored component to a newer registry version:
   ```bash
   pnpm dlx shadcn@latest diff <component>              # see if it's out of date
   pnpm dlx shadcn@latest add <component> --overwrite   # pull in the update
   ```
   Re-run the app's lint/typecheck/build after an `--overwrite`, since a
   registry update can change props or `data-*` attributes (as happened
   going from Radix-based to `@base-ui/react`-based primitives historically).

## Conventions

- Path alias `@/*` → `src/*` (see `tsconfig.json`).
- `src/components/ui/` is generated shadcn code — treat it as vendored; prefer
  composing/wrapping over editing it directly so `diff`/`--overwrite` stay useful.
- `src/components/` (non-`ui`) holds hand-written app components (e.g. `mode-toggle.tsx`, `theme-provider.tsx`).
- `@base-ui/react` has a different API shape than Radix (e.g. `render` prop instead of `asChild`, `data-open`/`data-closed` instead of `data-state`). Don't port Radix-era shadcn examples verbatim — check the installed component's actual prop types.
- Styling is Tailwind utility classes + `cn()` (`src/lib/utils.ts`, `clsx` + `tailwind-merge`); no CSS modules.
- Formatting/linting are enforced by `lint-staged` on commit (`*.{js,jsx,ts,tsx}` → eslint --fix + prettier; `*.{json,md,css}` → prettier). Don't bypass with `--no-verify` unless the user asks.

## Version constraints

- **TypeScript is capped at `^6.0.3`, not `^7`.** TypeScript 7 is the native
  (Go-based) compiler rewrite; `typescript-eslint` (pulled in by
  `eslint-config-next`) currently declares a peer dependency of
  `typescript: '>=4.8.4 <6.1.0'`. Installing TS 7 breaks linting. Re-check
  `npm view typescript-eslint peerDependencies` before bumping past 6.x.
- **ESLint is capped at `^9`, not `^10`.** `eslint-config-next`'s own plugin
  dependencies (`eslint-plugin-import`, `eslint-plugin-jsx-a11y`,
  `eslint-plugin-react`) still peer-depend on ESLint `^9` as of this writing.
  `pnpm peers check` will show unmet peers if you force ESLint 10.
- `@types/node` tracks the Node major actually used in CI/dev (`^24`, matching
  `node-version: 24` in `.github/workflows/ci.yml`), not npm's absolute latest.
- When bumping any dependency, verify with `pnpm peers check` and the actual
  peer-dependency ranges on npm rather than just taking the newest version —
  this stack has repeatedly shipped a new major ahead of its own ecosystem's
  support for it.

## Repo layout

```
src/app/            # App Router routes, layout, globals.css (Tailwind + theme tokens + motion)
  page.tsx                 # home: "¿Para qué es tu etiqueta?" beside a real photo, one KindCard per kind, "Recién salidas de la cortadora" (real planilla photos with captions, then "En el producto"), "¿Cuál es la diferencia?" (steps + table), how it works, Tienda strip (ShopCard compact), FAQ, trust line. Photos: every slot (home, Tienda groups, and each product: its page's slot after the details, passed in by product-route.tsx since the page is a client component, and its tiles, which show the photo once it exists or the drawing with a "Foto pendiente" mark until then) is in src/lib/photos.ts (the shop's own in public/photos/planilla/; a missing shot shows a "Foto pendiente" placeholder only in Vercel previews and local development, `showPhotoPlaceholders`, via PhotoFrame / PhotoPendingBadge, server-only; production shows the slot's own drawing or nothing, never stock photos)
  tienda/                  # /tienda: "Imprime tus etiquetas tú mismo", two printer cards (home/office laser vs label printer, with hints) that filter the ProductTile grid (?categoria=laser|termica) from src/lib/catalog/groups.ts
  etiquetas-para-productos/  # "Etiquetas para productos": the digital configurator (/configurador and /etiquetas-digitales redirect here)
  etiquetas-en-hoja/       # "Etiquetas en hoja carta": the laser designer (src/components/laser/; /etiquetas-laser redirects here)
  [uso]/                   # the twelve "Etiquetas para …" use pages (src/lib/label-uses.ts)
  hojas-laser/ rollos-termicos/ impresoras/ software/ ribbons/   # catalog product pages (ribbons: placeholder, price null, "Medidas y tipo por confirmar")
src/components/ui/  # shadcn-generated primitives (vendored)
src/components/site/       # header, footer, illustrations (sheet, roll), cut-sheet.tsx (planilla on the home productos card), page-intro.tsx (Tienda's title block), label-kind-intro.tsx (top of both label pages: promise, uses, link to the other kind), kind-card.tsx (home cards), kind-step-art.tsx (step drawings on the home page), faq.tsx
src/components/catalog/    # shared product page; product-tile.tsx (/tienda grid); shop-card.tsx (ShopCard, `compact` on the homepage)
src/components/configurator/  # digital configurator
src/lib/configurator/  # label catalog, sheet layout, pricing (pure, unit-tested)
src/lib/laser/      # laser formats, fit rules (fit.ts), printed-label pricing (pricing.ts), template PDFs/PNGs
src/lib/pricing/    # list-price → sale-price conversion for laser lines (list-price.ts)
src/components/laser/  # laser designer, format picker, label preview
src/app/api/laser/plantilla/[formato]/  # blank template download (PDF, or ?tipo=png)
src/lib/catalog/    # catalog products, variants and prices (null = "Precio por confirmar"); groups.ts = Tienda categories (a new product must be added to a group, or it won't show on /tienda; groups.test.ts checks)
src/lib/site.ts     # flat NAV_LINKS (label links built from label-kinds.ts), CREATE_LABEL_OPTIONS ("Crear etiqueta" menu, with LabelKindIcon), contact info
src/lib/label-kinds.ts  # every customer-facing word about the two custom labels (names, uses, steps, FAQ); rendered by LabelKindIntro, KindCard, Faq in src/components/site/
src/lib/fx/         # Banxico exchange rate (server-only)
src/lib/db/         # Drizzle client (getDb) and schema (server-only)
src/lib/auth/       # Better Auth config, server/client helpers, roles
src/lib/cart/       # cart items, guest storage, server actions, item kinds (kinds/)
src/lib/design-files/  # owned design-file uploads: prepare/finish actions, access rules, thumbnails, server helpers
src/components/cart/  # header cart button, CartProvider, cart view
src/app/carrito/    # cart page
src/lib/orders/     # checkout (startCheckout), order access rules, paid/canceled transitions
src/lib/stripe/     # Stripe client and Checkout helpers (server-only)
src/lib/print/      # print/cut files for digital labels: cutter frame + marks, outlines, PLT writer, planilla PDF (pdf-lib); facts.ts (what to print per line, for the admin block and the shop email)
src/lib/shipping/   # delivery types, Envia quotes (quoteShipping in server.ts, envia.ts), boxes (packages.ts), Estándar/Express (choices.ts), the cart's delivery choice
src/app/pedido/     # order status page (/pedido/[id])
src/lib/orders/{stages,events,admin,admin-actions,customer-email,mail,on-paid}.ts  # order stages, events, admin queries/actions, customer emails
src/lib/orders/{email,email-parts,email-preview,notify}.ts  # shop email, shared email frame, staff preview, sending
src/lib/admin/staff.ts  # staff guard for admin pages and actions
src/app/admin/      # admin panel (/admin/pedidos board + lists, /admin/ajustes)
src/app/api/stripe/webhook/  # Stripe webhook; marks orders paid (so does /pedido/[id] via confirmWithStripe)
src/app/api/design-files/  # owner-only file and thumbnail routes (/[id], /[id]/thumbnail); staff also for ordered files
src/app/api/designs/upload/  # Vercel Blob client-upload token route (only for prepared rows)
src/app/cuenta/     # account (sign-in required): layout + Mis pedidos, facturacion/
drizzle/            # generated SQL migrations (commit them)
scripts/            # Node scripts: db-check.mts, migrate-deploy.mts (runs on every production deploy),
                    # set-role.mts, auth-cli.config.ts (Better Auth CLI entry)
vercel.ts           # Vercel config: build command (build, then migrate production)
.github/workflows/  # CI: install → lint → typecheck → migration check → format:check → unit tests → build → e2e
```
