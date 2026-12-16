/**
 * How a state reads in the admin (the status pill, chips, section
 * statuses): done, neutral, needs attention, or wrong. One type for the
 * order page (`orders/overview.ts`) and Facturación (`invoicing/month-view.ts`).
 */
export type Tone = "ok" | "neutral" | "warn" | "error";
