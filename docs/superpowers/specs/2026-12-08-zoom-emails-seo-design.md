# Planilla zoom, emails round two, search and sharing

Three independent pieces, built in this order.

## A · Planilla zoom (digital designer)

Where: the "Planilla" view of `/etiquetas-para-productos`
(`src/components/configurator/preview-panel.tsx` around `SheetPreview`).

- Controls bottom right of the view: **−**, the level as a button ("100 %",
  "200 %", "400 %"; clicking it goes back to 100 %), **+**. Levels: 1, 2, 4.
  Buttons are real `<button>`s with `aria-label` ("Acercar", "Alejar",
  "Restablecer zoom"); − is disabled at 1, + at 4.
- Ctrl/⌘ + wheel steps the level, centered on the pointer; pinch on touch
  steps it centered between the fingers. Plain wheel scrolls the page as
  today.
- Zoomed in, dragging (mouse or one finger) pans; the cursor is `grab` /
  `grabbing`. Pan is clamped so the sheet always covers the view (no empty
  space past its edges). At 1 there is no pan and no grab cursor.
- The sheet is drawn by one wrapper with `transform: translate(x, y)
  scale(z)` (transform-origin top left), over the existing `SheetPreview`.
- Sharpness: `SheetPreview` takes `zoom` and multiplies its `pxPerIn` by it,
  so `useSharpSrc` asks for a copy sized to the zoomed label (capped by the
  existing levels in `downscale.ts`; past 1024 it uses the original).
- Reset to 1 (and pan to 0) when switching to "Etiqueta", when a new design
  loads, and when the label size or shape changes (the layout changes).
- State lives in a small hook `useZoomPan()` (pure clamp math in
  `src/lib/configurator/zoom.ts`, unit-tested).

## B · Emails, round two

### PNG thumbnails

`/api/pedidos/[id]/lineas/[posicion]/miniatura` keeps its token check and
now answers a PNG: the stored thumbnail resized with `sharp` to fit 128 ×
128 (never enlarged), `Content-Type: image/png`. Classic Outlook can't show
WebP; every client shows PNG. `sharp` becomes a direct dependency (it is
already installed through Next). A thumbnail sharp can't read answers 404
(the email shows its alt text).

### Refund email

- `sendsEmail("refund")` becomes true, so `refundOrder` sends the customer
  an email after the stage change, stored on the event like the others
  (errors shown in the panel, resendable while it is the latest event).
- `renderCustomerEmail(order, "refunded", opts)`: subject "Reembolsamos tu
  pedido EY-…", heading "Reembolsamos tu pedido", message "Te devolvimos
  ‹total›. Puede tardar de 5 a 10 días hábiles en verse en tu tarjeta.", no
  progress bar, no product list, "Ver mi pedido", contact footer, replyTo.
  `EmailStage` grows to include `refunded`.
- Admin toast after a refund: "Marcado como reembolsado. Le avisamos al
  cliente por correo." (or "…El correo al cliente no se envió." on failure);
  its undo text: "Se quitó el reembolso. El cliente ya recibió el correo del
  reembolso." Undoing sends nothing (undo events don't email).
- The preview page lists a sixth email, "Al cliente · Reembolso".

## C · Search and sharing

- **Site URL** (`src/lib/site-url.ts`): `metadataBase` for the root layout:
  production `https://${VERCEL_PROJECT_PRODUCTION_URL}`, else
  `https://${VERCEL_URL}`, else `http://localhost:3000`. So absolute share
  URLs follow `etiquetaya.com` once the domain is the production domain.
- **Titles and descriptions**: root layout title template `%s · EtiquetaYa`
  with default "EtiquetaYa · Etiquetas personalizadas en Monterrey" and a
  site description; pages set `title` (name only) and `description`:
  home (default), label pages (`labelKind().name` / `.promise`), Tienda
  ("Imprime tus etiquetas tú mismo" / its intro), products (`name` /
  `tagline`, via `productMetadata`). `openGraph` (type website, locale
  es_MX, siteName) and `twitter: { card: "summary_large_image" }` in the
  root layout.
- **Share images** with `next/og` `ImageResponse` (1200 × 630, PNG), one
  `opengraph-image.tsx` per page: `/`, `/etiquetas-para-productos`,
  `/etiquetas-en-hoja`, `/tienda`, and each product page. A shared
  renderer `src/lib/og/card.tsx` draws: brand blue background
  (`#2955d3` → `#2ebbe8` accent bar), "EtiquetaYa" small, the page title
  large, the one-line promise, and a simple inline drawing (planilla with
  rounded labels, letter sheet grid, roll, printer, or software window),
  plus "Impresas en Monterrey · Envíos a todo México". Default font (no
  font files). `twitter-image` reuses the same file.
- **robots.ts**: production (`VERCEL_ENV === "production"`) allows `/`,
  disallows `/admin`, `/api`, `/carrito`, `/cuenta`, `/pedido`, and points
  to the sitemap; any other environment disallows everything.
- **sitemap.ts**: `/`, both label pages, `/tienda`, every product page
  (`PRODUCTS`), with the site URL.
- **noindex**: `robots: { index: false }` on `/carrito`, `/cuenta`,
  `/pedido/[id]` and the admin layout.

## Testing

- `zoom.test.ts`: level steps (1 → 2 → 4, back), clamp keeps the sheet
  covering the view at each zoom, zooming at a point keeps that point under
  the pointer.
- e2e: Planilla shows the zoom controls; + goes to 200 %, the sheet's
  transform scales, − back to 100 %; the planilla image asks for a larger
  copy at 400 % than at 100 % (naturalWidth grows) for a small label.
- Thumbnail route: e2e on the existing test asserts `image/png` and a PNG
  signature for a WebP-stored thumbnail.
- Refund: `customer-email.test.ts` (subject, amount, no progress bar);
  `stages.test.ts` (`sendsEmail("refund")`); e2e admin: marking a refund
  shows "Le avisamos al cliente por correo"; preview lists "Reembolso".
- SEO: unit tests for the site URL helper; e2e fetches `/robots.txt`
  (disallow all outside production), `/sitemap.xml` (lists the pages), a
  page's `og:image` meta and that the image URL answers `image/png`, and
  `noindex` on `/carrito`.

## Out of scope

Converting stored thumbnails at upload, emails for undo, structured data
(JSON-LD), per-variant share images, zoom on the laser designer.
