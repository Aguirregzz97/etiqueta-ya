# Better emails: a warmer customer email and a shop email with the print files

## Goal

- Customer emails feel like a note from a real shop: their name, their own
  design as a thumbnail, a progress bar, what happens next and how to reach
  us (and replying works).
- The shop's "Nuevo pedido" email is a work order: for each custom label
  line, what to print (sheets, B/N or color, material or format) and the
  links to the print files, exactly as the admin order page shows them.

Mockups chosen: customer "A · Warm and visual", shop "A · Work cards".

## Customer emails (`src/lib/orders/customer-email.ts`)

One frame for every stage: the blue header with "Pedido EY-…", the content
card, and a footer:

> ¿Dudas? Escríbenos a ‹CONTACT.email› o por WhatsApp ‹CONTACT.whatsapp›
> EtiquetaYa · Monterrey, N.L.

(each contact shown only when set in `src/lib/site.ts`; email as a
`mailto:` link, WhatsApp as a `wa.me` link built like the site's
`whatsAppLink`).

- **Progress bar**: horizontal, four steps (Recibido · En producción · Listo
  or Enviado · Entregado; labels from `stageLabel`, "Nuevo" shown as
  "Recibido"), done steps a filled check, the current one a ring, upcoming
  empty, joined by a line. Tables and inline styles only. Replaces today's
  vertical track.
- **"new" (after payment)**:
  - Heading "¡Gracias, ‹first name›!" (first word of `order.name`), or
    "¡Gracias por tu pedido!" without a name. Message: "Recibimos tu pago.
    Ya tenemos tu diseño y empezamos a prepararlo." (without custom label
    lines: "Recibimos tu pago y empezamos a preparar tu pedido.").
  - "¿Qué sigue?" box: pickup "Tus etiquetas estarán listas en 3 días
    hábiles. Te avisaremos para que pases por ellas."; shipping "Tus
    etiquetas estarán listas en 3 días hábiles y con envío llegan en unos 2
    días más."
  - Product list: custom label lines with a 64 × 64 thumbnail of the design
    (see Thumbnails), catalog lines without an image; title, details,
    quantity, line price; then shipping, total, delivery, "Ver mi pedido".
- **in_production / ready (pickup) / ready (shipping, "Va en camino" with
  carrier and tracking) / delivered**: same frame with today's headings and
  messages, the progress bar and "Ver mi pedido"; no product list.
- Text versions keep the same content.
- **Reply-to**: `sendEmail` takes an optional `replyTo`; customer emails pass
  `CONTACT.email` when set, so replies reach the shop instead of the
  sending address.

## Shop email (`src/lib/orders/email.ts`)

- Header "Nuevo pedido EY-…", under it the total and "Envío a ‹CP›" or
  "Recoger en tienda". Subject unchanged: "Nuevo pedido EY-… · $…".
- Buttons: **Abrir en el panel** (`/admin/pedidos/<id>`) and **Ver pago en
  Stripe** (as today, when there is a payment intent).
- **"Para imprimir"**: one card per custom label line:
  - thumbnail, title plus the staff hint ("(digital)" / "(láser)"), file
    name, the line's details and price;
  - facts row: **Imprime** (N planillas / hojas, "(2 × 10)" for lines paid
    more than once, "M por planilla" under it for digital) · **Impresión**
    (A color / Blanco y negro) · **Material** (with laminado) for digital or
    **Formato** ("M por hoja") for laser;
  - buttons: Planilla (PDF) + Corte (PLT) for digital, Hoja (PDF) for laser
    plus "Imprime al 100 % (tamaño real).", and Diseño original for both;
  - the same warnings as the admin page (format placed by hand, marks
    touched, format no longer exists, size no longer fits, older line using
    today's settings).
- Catalog lines: a plain row (title, details, quantity, price).
- "Cliente y entrega": name, email (mailto), phone (tel), delivery and
  address; then shipping and the total (IVA incluido); then "Los archivos
  piden iniciar sesión como personal de la tienda."
- Text version with the same facts and the file URLs.

## Shared print facts (`src/lib/print/facts.ts`, pure)

The computation inside `src/components/admin/print-files.tsx` moves into

```ts
export type PrintFacts =
  | { kind: "digital"; ok: true; sheets: number; perSheet: number;
      quantity: number; material: string; laminate: string;
      files: PrintFile[]; notices: PrintNotice[] }
  | { kind: "laser"; ok: true; sheets: number; perSheet: number;
      quantity: number; print: "bw" | "color"; files: PrintFile[];
      notices: PrintNotice[] }
  | { kind: "digital" | "laser"; ok: false; notices: PrintNotice[] };
export interface PrintFile { label: string; path: string; primary: boolean }
export interface PrintNotice { tone: "info" | "warn" | "error"; text: string }
export function printFacts(line: {
  orderId: string; position: number; kind: string; config: unknown;
  printSpec: unknown; quantity: number;
}, settings: { digital: DigitalSettings; laser: LaserSettings }): PrintFacts | null;
```

`null` for catalog lines (and configs that don't parse). File paths are the
existing staff routes (`/api/admin/pedidos/<id>/lineas/<n>/planilla.pdf`,
`corte.plt`, `hoja.pdf`). The admin print block renders from it; the shop
email gets the facts computed by `sendShopEmail` (which reads the lines'
config and print spec with `getPaidLines` and today's settings), so
`renderShopEmail` stays pure.

## Thumbnails in emails

New route `GET /api/pedidos/[id]/lineas/[posicion]/miniatura?t=<token>`:
the token is the order's existing link token (`signOrderToken`, same as
"Ver mi pedido"); the route answers the line's design thumbnail only when
the token verifies, the order is paid, and the line has a `design_file`
with a thumbnail; anything else is 404. `Cache-Control: public,
max-age=86400`. Both emails use it with an absolute URL; images have alt
text ("Tu diseño" / the file name) so the emails read fine with images
blocked.

## Preview

A staff-only page `/admin/pedidos/[id]/correos` (link "Vista previa de
correos" on the admin order page) renders that order's shop email and each
customer stage email (new, in_production, ready, delivered) in iframes
(`srcDoc`), with their subjects. It sends nothing. Everyone else gets 404.

## Testing

- `facts.test.ts`: digital (sheets, per sheet, material, files), laser (B/N
  and color, format, Hoja file), quantity > 1, older line without print
  spec (info notice), unplaceable format (warn), retired laser format
  (error), catalog line → null.
- `email.test.ts`: work cards with facts, file links and thumbnail URL with
  token, staff hint, catalog row, panel link, text version.
- `customer-email.test.ts`: first-name greeting and fallback, "¿Qué sigue?"
  for pickup and shipping, thumbnails only on label lines, progress bar
  states, footer contact, stage emails without product list.
- Thumbnail route: token check (unit, pure helper) and e2e 404 without a
  valid token.
- e2e: the preview page shows both emails for a seeded order and is 404 for
  customers.

## Out of scope

Attachments, the refund email, dark-mode styles inside email clients, a
custom sending domain (still needed so emails reach anyone besides the
Resend account), new email kinds.
