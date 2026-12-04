# Pending before launch

Open items that block or affect going live. Check items off (or delete them)
as they land. Code that waits on the owner is marked `TODO(owner)`.

## Waiting on the owner

- [ ] **Laser sheet margins and gaps** (`src/lib/laser/formats.ts`).
      Provisional today: 30 and 80 use the matching Avery layouts (5160,
      5167), 1 and 2 have none, 50 is centered with no gap. Will be editable
      from `/admin/ajustes` once the settings page exists.
- [ ] **Printed laser minimum** (`src/lib/laser/pricing.ts`). The price lists
      say "Pedido mínimo 1 millar"; today the minimum is 1,000 labels, capped
      at 100 sheets. Confirm what it means for carta (1 per sheet) and media
      carta (2 per sheet).
- [ ] **Tienda prices and specs** for thermal rolls, ribbons, printers and
      DinLabel (`src/lib/catalog/products.ts`). They show "Precio por
      confirmar" and can't be added to the cart until priced.
- [ ] **Contact email and WhatsApp** for the site (`CONTACT` in
      `src/lib/site.ts`).

## Production setup (Vercel → Production environment)

Set every variable the code reads:

| Variable | Notes |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Production Neon branch |
| `BETTER_AUTH_SECRET` | New random secret, not the dev one |
| `BETTER_AUTH_URL` | The real domain, e.g. `https://…` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Also add the production redirect URI in Google Cloud Console |
| `STRIPE_SECRET_KEY` | The company's **live** key |
| `STRIPE_WEBHOOK_SECRET` | From a live-mode webhook endpoint pointing at `https://<domain>/api/stripe/webhook` |
| `RESEND_API_KEY` | Resend key for the verified domain |
| `ORDER_FROM_EMAIL` | Sender address on the verified domain (falls back to `onboarding@resend.dev`) |
| `ORDER_NOTIFY_EMAIL` | Who gets the shop's new-order email (one address today) |
| `BANXICO_TOKEN` | Live exchange rate; without it prices use the 19.75 fallback |
| `ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN` | Production Blob store for design files |

Then:

- [ ] Run `pnpm db:migrate` against the production database.
- [ ] Make the owner account an owner: `pnpm auth:set-role <email> owner`
      (with `DATABASE_URL` pointing at production), so `/admin` works.
- [ ] Place one real low-value order end to end (payment, webhook, both
      emails, admin panel) and refund it.

## Email (Resend)

- [ ] Verify the sending domain in Resend (add its DNS records).
- [ ] Set `ORDER_FROM_EMAIL` to an address on that domain.
- [ ] Decide which admins get the new-order email. `ORDER_NOTIFY_EMAIL`
      takes a single address today; several recipients need a small code
      change (a comma-separated list, or a setting in `/admin/ajustes`).

## Open decisions

- [ ] Should a square logo prefer the small laser formats over carta?
- [ ] Link the laser designer to the blank sheets in the Tienda?
- [ ] A "contáctanos" message for very large orders, above Stripe's per-item
      amount limit?

## In progress

- [ ] **Admin settings page** (`/admin/ajustes`): commission and utilidad
      for digital labels, laser labels and the Tienda; digital planilla
      margins and gap; per-format laser margins and gaps; version history.
      Design under discussion.
