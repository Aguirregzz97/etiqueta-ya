// The cart's delivery choice, kept in the browser for guests and accounts
// alike (it isn't a cart line). The address is entered when paying.
import { isFulfillment, type Delivery, type Fulfillment } from "./delivery";

const KEY = "etiquetaya:delivery:v1";

export interface DeliveryDraft {
  method: Fulfillment;
}

export const PICKUP: DeliveryDraft = { method: "pickup" };

export function readDelivery(): DeliveryDraft {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      method?: unknown;
    } | null;
    return raw && isFulfillment(raw.method) ? { method: raw.method } : PICKUP;
  } catch {
    return PICKUP;
  }
}

export function writeDelivery(draft: DeliveryDraft): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Private mode or full storage: the choice just isn't remembered.
  }
}

/** What checkout gets. */
export function toDelivery(draft: DeliveryDraft): Delivery {
  return { method: draft.method };
}
