import "server-only";
// Facturapi (facturapi.io), the PAC that stamps our CFDI: customers (with
// the SAT's check of their data), invoices, their PDF and XML, and
// cancellations. The key decides the mode: sk_test_… makes test invoices
// with no fiscal validity; sk_live_… real ones.
import type { BillingData } from "./billing";
import type { InvoiceItem } from "./items";

const API = "https://www.facturapi.io/v2";
const TIMEOUT_MS = 30_000;

/** Facturapi answered and refused (4xx): nothing was created or changed. */
export class FacturapiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = "FacturapiError";
  }
}

export function facturapiConfigured(): boolean {
  return Boolean(process.env.FACTURAPI_KEY);
}

/** True with a test key: invoices are practice, never reach the SAT. */
export function facturapiTestMode(): boolean {
  return (process.env.FACTURAPI_KEY ?? "").startsWith("sk_test_");
}

async function request(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    query?: Record<string, string>;
  } = {},
): Promise<Response> {
  const key = process.env.FACTURAPI_KEY;
  if (!key) throw new FacturapiError("Facturación no configurada.", 0);
  const url = new URL(`${API}${path}`);
  for (const [k, v] of Object.entries(init.query ?? {}))
    url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  // A refusal is an answer: say why. A 5xx is not (it may have worked).
  if (res.status >= 400 && res.status < 500) {
    let message = `Facturapi respondió ${res.status}.`;
    let code: string | null = null;
    try {
      const body = (await res.json()) as { message?: string; code?: string };
      if (body.message) message = body.message;
      code = body.code ?? null;
    } catch {
      // Not JSON: keep the status.
    }
    throw new FacturapiError(message, res.status, code);
  }
  if (!res.ok) throw new Error(`facturapi ${path}: ${res.status}`);
  return res;
}

async function json<T>(
  path: string,
  init?: Parameters<typeof request>[1],
): Promise<T> {
  return (await (await request(path, init)).json()) as T;
}

/** The customer as Facturapi takes it (saved, or inline on an invoice). */
export const customerBody = (b: BillingData, fallbackEmail: string | null) => ({
  legal_name: b.legalName,
  tax_id: b.rfc,
  tax_system: b.taxSystem,
  email: b.email || fallbackEmail || undefined,
  address: { zip: b.zip },
});

/**
 * Saves the customer in Facturapi (new, or updates `id`) and asks the SAT
 * whether the RFC, name, CP and régimen match its records. Returns the
 * customer's id and the SAT's objections (empty: valid).
 */
export async function saveCustomer(
  billing: BillingData,
  opts: { id?: string | null; email?: string | null },
): Promise<{ id: string; problems: string[] }> {
  const body = customerBody(billing, opts.email ?? null);
  let id = opts.id ?? null;
  try {
    id = id
      ? (
          await json<{ id: string }>(`/customers/${id}`, {
            method: "PUT",
            body,
          })
        ).id
      : null;
  } catch (error) {
    // Deleted in Facturapi's dashboard: make a new one.
    if (!(error instanceof FacturapiError && error.status === 404)) throw error;
    id = null;
  }
  id ??= (await json<{ id: string }>("/customers", { method: "POST", body }))
    .id;
  const check = await json<{
    is_valid: boolean;
    errors?: { message: string }[];
  }>(`/customers/${id}/tax-info-validation`);
  return {
    id,
    problems: check.is_valid ? [] : (check.errors ?? []).map((e) => e.message),
  };
}

export interface FacturapiInvoice {
  id: string;
  /** Folio fiscal. */
  uuid: string;
  status: "valid" | "canceled" | "pending" | "draft";
  cancellation_status?: string | null;
  series?: string | null;
  folio_number?: number | null;
  total: number;
  external_id?: string | null;
}

/**
 * Stamps an invoice. `key` (our invoice row's id) is both the idempotency
 * key and the external id: asking twice can't make two, and an answer that
 * got lost is found again with `findInvoice`.
 */
export async function createInvoice(input: {
  key: string;
  customer: string | Record<string, unknown>;
  items: InvoiceItem[];
  paymentForm: string;
  use?: string;
  global?: { periodicity: "month"; months: string; year: number };
}): Promise<FacturapiInvoice> {
  try {
    return await json<FacturapiInvoice>("/invoices", {
      method: "POST",
      body: {
        customer: input.customer,
        items: input.items,
        payment_form: input.paymentForm,
        payment_method: "PUE",
        ...(input.use ? { use: input.use } : {}),
        ...(input.global ? { global: input.global } : {}),
        external_id: input.key,
        idempotency_key: input.key,
      },
    });
  } catch (error) {
    // Made before (a lost answer): it's the one with our id.
    if (
      error instanceof FacturapiError &&
      error.code === "idempotency_key_in_use"
    ) {
      const found = await findInvoice(input.key);
      if (found) return found;
      // Still being stamped by the first request: not a refusal. Unknown,
      // so the claim stays and a retry finds it (never a second CFDI).
      throw new Error(`facturapi: ${input.key} still in progress`);
    }
    throw error;
  }
}

/** The invoice made with our `key`, if Facturapi has one. */
export async function findInvoice(
  key: string,
): Promise<FacturapiInvoice | null> {
  const list = await json<{ data: FacturapiInvoice[] }>("/invoices", {
    query: { external_id: key, limit: "1" },
  });
  return list.data[0] ?? null;
}

export async function invoiceFile(
  id: string,
  kind: "pdf" | "xml",
): Promise<Uint8Array> {
  const res = await request(`/invoices/${encodeURIComponent(id)}/${kind}`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Asks the SAT to cancel. Motive 02: issued with errors, nothing replaces
 * it; 03: the sale didn't happen. Big invoices may wait for the customer's
 * acceptance (`cancellation_status` "pending").
 */
export async function cancelInvoice(
  id: string,
  motive: "02" | "03",
): Promise<FacturapiInvoice> {
  return json<FacturapiInvoice>(`/invoices/${encodeURIComponent(id)}`, {
    method: "DELETE",
    query: { motive },
  });
}

export async function getInvoice(id: string): Promise<FacturapiInvoice> {
  return json<FacturapiInvoice>(`/invoices/${encodeURIComponent(id)}`);
}
