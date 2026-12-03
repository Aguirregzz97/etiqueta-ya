// Order shapes shared by the server, the webhook handler and the order page.
// Pure: no server-only imports.

import type { Stage } from "./stages";

export const ORDER_STATUSES = [
  "pending",
  "awaiting_payment",
  "paid",
  "canceled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** What the customer and the shop see, e.g. "EY-1042". */
export function orderLabel(number: number): string {
  return `EY-${number}`;
}

/** A cart line frozen for an order (before it has an order id). */
export interface OrderLineDraft {
  cartLineId: string;
  position: number;
  kind: string;
  config: unknown;
  title: string;
  details: string[];
  quantity: number;
  /** Unit price in centavos, IVA included. */
  unitCentavos: number;
  designFileId: string | null;
}

export type OrderLineRecord = Omit<OrderLineDraft, "config">;

export interface OrderRecord {
  id: string;
  number: number;
  status: OrderStatus;
  stage: Stage;
  ownerUserId: string | null;
  ownerGuestId: string | null;
  email: string | null;
  name: string | null;
  phone: string | null;
  totalCentavos: number;
  stripePaymentIntentId: string | null;
  notifiedAt: Date | null;
  createdAt: Date;
  paidAt: Date | null;
  lines: OrderLineRecord[];
}
