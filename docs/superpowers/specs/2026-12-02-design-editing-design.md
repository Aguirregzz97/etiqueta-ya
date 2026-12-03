# Design files and editing from the cart — Design

Follows the cart (`2026-12-02-cart-design.md`). Next after this: Stripe
checkout, then "Mis diseños" and the admin panel.

## Goal

A customer can open a custom label from the cart, change it in the
configurator (options, size, quantity, or the file itself), and save it back
over the same cart line. This works for guests on the same browser and for
signed-in customers on any device. Every uploaded file has an owner, and only
that owner can fetch it.

## Concepts

- **`design_file`** — one uploaded artwork file and its owner. Product-agnostic:
  the same table serves digital labels now and laser labels or other products
  later. It knows nothing about size, shape or material.
- **Cart items** (and later orders and saved designs) keep the product choice
  as `kind` + `config`; a custom label's config references a `design_file` by
  id. A future "Mis diseños" table stores `kind` + `config` + `designFileId`
  too; this step does not create it.

## Ownership

- **Guest id.** The first time a browser without a session prepares an upload,
  the server sets a cookie `ey_guest` holding a random UUID: `HttpOnly`,
  `Secure` (production), `SameSite=Lax`, `Path=/`, max-age one year. It is a
  bearer token like a session id: unguessable, never shown or logged.
- **Owner of a row:** `owner_user_id` when the uploader is signed in, otherwise
  `owner_guest_id`. Exactly one is set.
- **Access rule** (one helper, used everywhere): a request may use a
  `design_file` when its session user equals `owner_user_id`, or its `ey_guest`
  cookie equals `owner_guest_id`. Anything else is treated as not found (404),
  never 403, so ids can't be probed.
- **Sign-in:** the first account cart load after sign-in (`getCart` or
  `mergeGuestCart`) also reassigns every row owned by the browser's guest id to
  the user (`owner_user_id = user, owner_guest_id = null`). The cookie is kept;
  later guest uploads in that browser are owned by the guest id again.

## Table `design_file`

| Column           | Type                                              |
| ---------------- | ------------------------------------------------- |
| `id`             | text, primary key (UUID, server-generated)        |
| `owner_user_id`  | text, null, FK `user.id` on delete cascade        |
| `owner_guest_id` | text, null                                        |
| `pathname`       | text, not null, unique — `designs/<id>.<ext>`     |
| `file_name`      | text, not null — the customer's original name     |
| `format`         | text, not null — `DesignFormat`                   |
| `size_bytes`     | integer, not null                                 |
| `width_px`       | integer, null — images only                       |
| `height_px`      | integer, null                                     |
| `thumbnail`      | text, null — artwork preview data URL (≤ 20 000)  |
| `uploaded_at`    | timestamp, null — set when the upload completes   |
| `created_at`     | timestamp, not null, default now()                |

Check constraint: exactly one of `owner_user_id` / `owner_guest_id` is set.
Indexes on `owner_user_id` and `owner_guest_id`. Ships through the normal
migration flow; it only adds a table, so it is backward-compatible.

## Upload flow (replaces the current one)

1. **Prepare** — server action `prepareDesignUpload({ fileName, format,
   sizeBytes })`: validates the format and `MAX_FILE_BYTES`, ensures the guest
   cookie (guests), inserts a `design_file` row with its owner and pathname
   `designs/<id>.<ext>`, returns `{ id, pathname }`.
2. **Upload** — the browser calls `upload(pathname, file, { access: "private",
   handleUploadUrl: "/api/designs/upload", clientPayload: id, … })`. The token
   route now requires that `clientPayload` names a row the requester may use,
   that the pathname equals that row's pathname, and that `uploaded_at` is
   still null. It issues the token with `addRandomSuffix: false`,
   `allowOverwrite: false`, the row's content type and `MAX_FILE_BYTES`.
3. **Finish** — server action `finishDesignUpload(id, { widthPx?, heightPx?,
   thumbnail? })`: owner-checked; sets `uploaded_at` (after confirming the blob
   exists with `head()`), the pixel size and the thumbnail.

The cart item stores `designFileId` plus `fileName` and `format` (for the line
text without a lookup).

## Thumbnails: artwork only

The stored thumbnail is the **artwork itself**, downscaled (longer side
256 px, ≤ 20 000 characters, same encoding fallbacks as today), not the label.
The cart draws the label around it from the line's config: the shape, the
material colour and the margin as SVG (`shapePath`, `artPath`), with the
artwork as an `<image preserveAspectRatio="xMidYMid slice">` clipped to the art
box — the same "cover" fit as the configurator. So changing size, shape or
margin never needs a new thumbnail, and two lines can share a file.

Formats the browser can't render (`.cdr`, `.ai` without PDF) have no thumbnail;
the cart shows the shape with the format badge, as today.

## Routes

- `GET /api/design-files/[id]/thumbnail` — owner-checked; decodes the stored
  data URL and returns the image with `Cache-Control: private, max-age=86400`.
  404 when there is no thumbnail or no access.
- `GET /api/design-files/[id]` — owner-checked; streams the private blob with
  `get()` using the environment's store token. Headers: the stored content
  type, `Content-Disposition: attachment; filename="…"` (RFC 5987 encoded),
  `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`,
  `Cache-Control: private, no-store`.

## Cart items

- `digital-label` config: `design` is either
  - **new:** `{ designFileId, fileName, format }`, or
  - **legacy:** today's `{ pathname, fileName, format, sizeBytes, widthPx?,
    heightPx?, thumbnail? }` (items already in carts keep working; they show
    their own thumbnail and get no "Editar").
- New items must use the new shape (the configurator only writes it).
- **Server checks:** `addCartItem`, `replaceCartItem` and `mergeGuestCart`
  reject (or, in a merge, drop) a new-shape item whose `designFileId` the
  requester may not use or whose upload isn't finished. Guest carts in
  localStorage are not checked until they reach the server (merge, later
  checkout).
- **Line image:** new-shape items render the label SVG with the thumbnail
  route as the artwork; legacy items keep `thumbnail` / shape-and-badge.

## Editing from the cart

- New-shape custom-label lines show **"Editar"** next to "Quitar". It links to
  `/etiquetas-digitales?editar=<lineId>`.
- The configurator, given `editar`, waits for the cart to be ready, finds the
  line, loads its config, fetches the original through
  `/api/design-files/[id]`, and runs it through the existing `loadDesign`, so
  the preview, price and validations behave exactly as for a fresh upload.
  While loading it shows "Cargando tu diseño…".
- **Editing mode:** a bar above the options, "Editando un producto de tu
  carrito · Cancelar" (Cancelar → `/carrito`), and the add button reads
  **"Actualizar carrito"**.
- **Saving:** if the file is unchanged, the existing `designFileId` is reused
  (no upload); if the customer picked a new file, it goes through the upload
  flow as a new `design_file`. Then the line is **replaced in place**: same
  line id, position and line quantity; new config. Then navigate to
  `/carrito`.
- Provider: new `replace(lineId, input)`; guest → rewrite localStorage; signed
  in → server action `replaceCartItem(lineId, input)` through the queue.
- **Not editable:** line missing, legacy item, or 404 from the file route (e.g.
  cookies cleared, other browser as a guest) → "No encontramos este diseño en
  tu carrito." with a link to start a new one; the query param is dropped.

## Errors

- Prepare/upload/finish failure → "No pudimos subir tu diseño. Intenta de
  nuevo."; nothing is added or replaced.
- Replace failure → the provider's existing messages; the cart line is
  unchanged.
- File routes never reveal whether an id exists.

## Testing

- Unit: the access helper (user owner, guest owner, wrong user, wrong guest,
  neither); pathname construction; config schema (new and legacy shapes, mixed
  or invalid rejected); `replaceLine` op (keeps id, position, quantity).
- e2e (guest; uploads to the staging store are fine locally, skipped in CI
  where there is no Blob token): upload → add → "Editar" → change size →
  "Actualizar carrito" → the same single line shows the new size; a second
  browser context gets 404 for that design file and thumbnail.
- Manual: sign in with a guest cart containing an edited label → edit it again
  on another device.

## Out of scope

Stripe checkout, "Mis diseños", the admin panel and staff downloads, cleaning
up unused files (now straightforward: rows with no cart, order or saved-design
reference), rate limiting the upload route (Vercel Firewall, before launch).
