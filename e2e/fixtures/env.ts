/**
 * Specs that use staging (database, Blob store, Stripe/Facturapi/Envia
 * test modes) run locally and in the weekly "Staging tests" workflow
 * (`.github/workflows/staging-tests.yml`, which sets E2E_STAGING), but not
 * in the CI that runs on every push: it has none of those secrets.
 */
export const noStaging = !!process.env.CI && !process.env.E2E_STAGING;
