# Pending before launch

Open items that block or affect going live. Check items off (or delete them)
as they land. Code that waits on the owner is marked `TODO(owner)`.

## Waiting on the owner

- [ ] **Laser sheet margins and gaps**: enter the real values in
      `/admin/ajustes` → Etiqueta láser → Formatos. Provisional defaults
      today: 30 and 80 use the matching Avery layouts (5160, 5167), 1 and 2
      have none, 50 is centered with no gap.
- [ ] **Small-order pricing**: confirm the starting values in
      `/admin/ajustes` — per-job charge 150 MXN (digital, laser bw and color),
      minimum 10 sheets (digital and laser), laser sheet cost 0.39 USD (bw) /
      0.55 USD (color), blank sheets 0.39 USD per sheet in packs of 100.
- [ ] **Tienda prices and specs** for thermal rolls, ribbons, printers and
      DinLabel (`src/lib/catalog/products.ts`). They show "Precio por
      confirmar" and can't be added to the cart until priced.
- [ ] **Contact email and WhatsApp** (`CONTACT` in `src/lib/site.ts`):
      provisional values for now; replace them with the shop's own. They show
      in the footer and in the cart's large-order notice.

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
| `ORDER_NOTIFY_EMAIL` | Fallback for the new-order email while `/admin/ajustes` → Avisos is empty; several addresses separated by commas |
| `BANXICO_TOKEN` | Live exchange rate; without it prices use the 19.75 fallback |
| `ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN` | Production Blob store for design files |

Then:

- Migrations need no manual step: every production deploy runs
  `pnpm db:migrate:deploy` (`vercel.ts`), so the first deploy of `main`
  creates `settings_version`.
- [ ] Make the owner account an owner: `pnpm auth:set-role <email> owner`
      (with `DATABASE_URL` pointing at production), so `/admin` works and
      `/admin/ajustes` can be edited (`staff` can only look). The person
      must have signed in with Google once.
- [ ] Place one real low-value order end to end (payment, webhook, both
      emails, admin panel) and refund it.

## Email (Resend)

- [ ] Verify the sending domain in Resend (add its DNS records).
- [ ] Set `ORDER_FROM_EMAIL` to an address on that domain.
- [ ] Decide which admins get the new-order email and enter them in
      `/admin/ajustes` → Avisos (up to 10). While that list is empty,
      `ORDER_NOTIFY_EMAIL` is used (comma-separated for several).

## Open decisions

- [ ] Should a square logo prefer the small laser formats over carta?
