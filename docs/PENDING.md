# Pending before launch

Open items that block or affect going live. Check items off (or delete them)
as they land. Code that waits on the owner is marked `TODO(owner)`.

Last checked against Vercel's Production variables: 2026-12-21.

## Production variables (Vercel → Settings → Environment Variables → Production)

### Missing: set these

| Variable | Where it comes from | Without it |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Company's Stripe account, **live** mode → Developers → API keys | Cart shows "Finalizar compra · Próximamente" |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Same page (`pk_live_…`); needs a redeploy (build-time) | Same |
| `STRIPE_WEBHOOK_SECRET` | Live webhook endpoint `https://<domain>/api/stripe/webhook`, events `checkout.session.completed`, `.async_payment_succeeded`, `.async_payment_failed`, `.expired` | Orders only confirm when the customer returns to `/pedido` |
| `RESEND_API_KEY` | Resend, key for the verified domain | No emails at all (the shop email makes the webhook retry) |
| `ORDER_FROM_EMAIL` | An address on the verified domain | Sends from `onboarding@resend.dev` (only reaches the Resend owner) |
| `ORDER_NOTIFY_EMAIL` | Optional fallback while Ajustes → Avisos is empty (comma-separated) | — if Avisos is filled |
| `ENVIA_API_TOKEN` | Envia **production** token (api.envia.com) | Shipping can't be quoted: pickup only |
| `FACTURAPI_KEY` | Facturapi **live** key (`sk_live_…`), after uploading the CSD; needs a redeploy (it sets the build-time `NEXT_PUBLIC_INVOICING`) | Every invoicing screen hides |

### Already set in Production

`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`,
`BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN`, `CRON_SECRET`,
`NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `BANXICO_TOKEN`.

When the real domain is connected: update `BETTER_AUTH_URL` to it and add
its redirect URI (`https://<domain>/api/auth/callback/google`) in Google
Cloud Console.

## Accounts and services

- [ ] **Stripe:** company account activated, live keys and webhook (above);
      Settings → Business → Customer emails → "Successful payments" on.
- [ ] **Resend:** verify the sending domain (DNS records), then set
      `ORDER_FROM_EMAIL`.
- [ ] **soporte@etiquetaya.com mailbox:** create it and check it receives
      mail. It's the site's contact (`CONTACT` in `src/lib/site.ts`) and the
      reply-to of every order and invoice email, so customer replies are
      lost until it exists. Also check WhatsApp is set up on
      +52 81 1778 0065.
- [ ] **Envia:** production account with balance, production token.
- [ ] **Facturapi:** live organization with the company's data, upload the
      CSD (.cer, .key, password), live key.

## Branding (set by hand in each dashboard)

The logo files are in the owner's `EtiquetaYa/logos/stripe/` folder (made
from `public/brand/`).

- [ ] **Stripe** (receipts and Stripe's payment emails): Dashboard →
      Settings → Branding. Icon `etiquetaya-stripe-icon.png`, logo
      `etiquetaya-stripe-logo.png`, brand color `#1D438C`.
- [ ] **Facturapi** (the invoice PDF): upload the logo
      (`etiquetaya-stripe-logo.png`) in the live organization's settings.

## Ajustes in production (`/admin/ajustes`)

- [ ] **Envío → Dirección de origen:** the shop's real address (needed for
      guías), boxes and weights.
- [ ] **Facturación:** the accountant confirms the SAT product/unit keys and
      sets "El panel la emite desde" (the first month the panel issues the
      factura global; earlier months stay with the accountant).
- [ ] **Avisos:** who gets the new-order email.
- [ ] **Small-order pricing:** confirm the per-job charges, waiver amounts,
      minimum sheets and sheet costs.

## Waiting on the owner (code)

- [ ] **Tienda prices and specs** for thermal rolls, ribbons and printers
      (`src/lib/catalog/products.ts`). They show "Precio por confirmar" and
      can't be paid for until priced. (DinLabel is bought on dinlabel.com.)

## Launch day

- Migrations need no manual step: every production deploy runs
  `pnpm db:migrate:deploy` (`vercel.ts`).
- [ ] Make the owner account an owner: `pnpm auth:set-role <email> owner`
      with `DATABASE_URL` pointing at production (the person must have
      signed in with Google once).
- [ ] Place one real low-value order end to end (payment, webhook, both
      emails, guía, delivery → invoice) and refund it (cancel its invoice,
      motive 03, and the guía).

## Open decisions

- [ ] Should a square logo prefer the small laser formats over carta?
