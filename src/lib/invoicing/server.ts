import "server-only";
// Invoices and billing data in the database: customers' profiles, orders'
// billing data, invoice rows (claimed before Facturapi is asked) and the
// month's orders for the factura global.
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import { billingProfile, invoice, invoiceOrder, order } from "@/lib/db/schema";
import type { BillingData, OrderBilling } from "./billing";
import { folioOf } from "./folio";
import { monthRange } from "./period";

export type InvoiceStatus = "creating" | "valid" | "failed" | "canceled";

export interface InvoiceRow {
  id: string;
  kind: "order" | "global";
  orderId: string | null;
  month: string;
  status: InvoiceStatus;
  facturapiId: string | null;
  uuid: string | null;
  series: string | null;
  folioNumber: number | null;
  totalCentavos: number | null;
  error: string | null;
  cancellationStatus: string | null;
  emailedAt: Date | null;
  emailError: string | null;
  createdAt: Date;
  canceledAt: Date | null;
}

const asRow = (r: typeof invoice.$inferSelect): InvoiceRow => ({
  ...r,
  kind: r.kind as InvoiceRow["kind"],
  status: r.status as InvoiceStatus,
});

/* ---------- Billing profiles ---------- */

export interface BillingProfile extends BillingData {
  facturapiCustomerId: string | null;
}

export async function getBillingProfile(
  userId: string,
): Promise<BillingProfile | null> {
  const [row] = await getDb()
    .select()
    .from(billingProfile)
    .where(eq(billingProfile.userId, userId))
    .limit(1);
  if (!row) return null;
  return {
    rfc: row.rfc,
    legalName: row.legalName,
    zip: row.zip,
    taxSystem: row.taxSystem,
    cfdiUse: row.cfdiUse,
    email: row.email,
    facturapiCustomerId: row.facturapiCustomerId,
  };
}

export async function saveBillingProfile(
  userId: string,
  data: BillingData,
  facturapiCustomerId: string,
): Promise<void> {
  const values = { ...data, facturapiCustomerId, updatedAt: new Date() };
  await getDb()
    .insert(billingProfile)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: billingProfile.userId, set: values });
}

export async function deleteBillingProfile(userId: string): Promise<void> {
  await getDb().delete(billingProfile).where(eq(billingProfile.userId, userId));
}

/* ---------- Orders' billing data ---------- */

/**
 * Sets (or clears) the data an order is invoiced to. Only while it has no
 * live invoice of its own and isn't in a live factura global.
 */
export async function setOrderBilling(
  orderId: string,
  billing: OrderBilling | null,
): Promise<boolean> {
  const result = await getDb().execute(sql`
    update "order" set billing = ${billing ? JSON.stringify(billing) : null}::jsonb
    where id = ${orderId} and status = 'paid'
      and not exists (
        select 1 from invoice
        where invoice.order_id = ${orderId} and invoice.kind = 'order'
          and invoice.status in ('creating', 'valid'))
      and not exists (
        select 1 from invoice_order
        join invoice on invoice.id = invoice_order.invoice_id
        where invoice_order.order_id = ${orderId}
          and invoice.status in ('creating', 'valid'))
    returning id`);
  return result.rows.length > 0;
}

/* ---------- Invoices ---------- */

/** An order's own invoices, newest first, and the live global it's in. */
export async function invoicesOfOrder(orderId: string): Promise<{
  own: InvoiceRow[];
  global: InvoiceRow | null;
}> {
  const db = getDb();
  const [own, globals] = await Promise.all([
    db
      .select()
      .from(invoice)
      .where(and(eq(invoice.orderId, orderId), eq(invoice.kind, "order")))
      .orderBy(desc(invoice.createdAt)),
    db
      .select({ row: invoice })
      .from(invoiceOrder)
      .innerJoin(invoice, eq(invoice.id, invoiceOrder.invoiceId))
      .where(
        and(
          eq(invoiceOrder.orderId, orderId),
          inArray(invoice.status, ["creating", "valid"]),
        ),
      )
      .limit(1),
  ]);
  return {
    own: own.map(asRow),
    global: globals[0] ? asRow(globals[0].row) : null,
  };
}

export async function getInvoiceRow(id: string): Promise<InvoiceRow | null> {
  const [row] = await getDb()
    .select()
    .from(invoice)
    .where(eq(invoice.id, id))
    .limit(1);
  return row ? asRow(row) : null;
}

/** The month's live factura global, if any. */
export async function liveGlobal(month: string): Promise<InvoiceRow | null> {
  const [row] = await getDb()
    .select()
    .from(invoice)
    .where(
      and(
        eq(invoice.kind, "global"),
        eq(invoice.month, month),
        inArray(invoice.status, ["creating", "valid"]),
      ),
    )
    .limit(1);
  return row ? asRow(row) : null;
}

/** Claims an order's invoice ("creating"); null if it already has one. */
export async function claimOrderInvoice(input: {
  orderId: string;
  month: string;
  byUserId: string | null;
}): Promise<string | null> {
  const id = crypto.randomUUID();
  try {
    await getDb().insert(invoice).values({
      id,
      kind: "order",
      orderId: input.orderId,
      month: input.month,
      status: "creating",
      createdByUserId: input.byUserId,
    });
    return id;
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/**
 * Claims the month's factura global with its orders, in one statement.
 * Orders that got an invoice of their own (or billing data) meanwhile are
 * left out; "taken" when the month already has a live global, "empty"
 * (and nothing kept) when none of the orders is left.
 */
export async function claimGlobal(input: {
  month: string;
  orderIds: string[];
  byUserId: string | null;
}): Promise<{ id: string; orderIds: string[] } | "taken" | "empty"> {
  const id = crypto.randomUUID();
  try {
    const result = await getDb().execute(sql`
      with claimed as (
        insert into invoice (id, kind, month, status, created_by_user_id)
        values (${id}, 'global', ${input.month}, 'creating', ${input.byUserId})
        returning id
      )
      insert into invoice_order (invoice_id, order_id)
      select claimed.id, o.id from claimed, "order" o
      -- Ids are UUIDs (no commas): one text parameter, split here.
      where o.id = any(string_to_array(${input.orderIds.join(",")}, ','))
        and o.billing is null
        and not exists (
          select 1 from invoice i
          where i.order_id = o.id and i.kind = 'order'
            and i.status in ('creating', 'valid'))
      returning order_id`);
    const orderIds = result.rows.map(
      (r) => (r as { order_id: string }).order_id,
    );
    if (orderIds.length === 0) {
      // Never stamp an empty global (nor let one block the month).
      await getDb().delete(invoice).where(eq(invoice.id, id));
      return "empty";
    }
    return { id, orderIds };
  } catch (error) {
    if (isUniqueViolation(error)) return "taken";
    throw error;
  }
}

/** The orders a factura global claimed, whatever their stage now. */
export async function globalOrders(invoiceId: string): Promise<
  {
    id: string;
    number: number;
    totalCentavos: number;
    stripePaymentIntentId: string | null;
  }[]
> {
  const result = await getDb().execute(sql`
    select o.id, o.number, o.total_centavos, o.stripe_payment_intent_id
    from invoice_order io join "order" o on o.id = io.order_id
    where io.invoice_id = ${invoiceId}
    order by o.number`);
  return result.rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      id: r.id as string,
      number: Number(r.number),
      totalCentavos: Number(r.total_centavos),
      stripePaymentIntentId: (r.stripe_payment_intent_id as string) ?? null,
    };
  });
}

export async function completeInvoice(
  id: string,
  fields: {
    facturapiId: string;
    uuid: string;
    series: string | null;
    folioNumber: number | null;
    totalCentavos: number;
  },
): Promise<void> {
  await getDb()
    .update(invoice)
    .set({ ...fields, status: "valid", error: null })
    .where(eq(invoice.id, id));
}

/** Facturapi refused: kept as history, the order can be invoiced again. */
export async function failInvoice(id: string, error: string): Promise<void> {
  await getDb()
    .update(invoice)
    .set({ status: "failed", error: error.slice(0, 500) })
    .where(eq(invoice.id, id));
}

export async function setCancellation(
  id: string,
  canceled: boolean,
  cancellationStatus: string | null,
): Promise<void> {
  await getDb()
    .update(invoice)
    .set(
      canceled
        ? { status: "canceled", canceledAt: new Date(), cancellationStatus }
        : { cancellationStatus },
    )
    .where(eq(invoice.id, id));
}

export async function recordInvoiceEmail(
  id: string,
  error: string | null,
): Promise<void> {
  await getDb()
    .update(invoice)
    .set(
      error
        ? { emailError: error.slice(0, 200) }
        : { emailedAt: new Date(), emailError: null },
    )
    .where(eq(invoice.id, id));
}

/** When the order was (last) marked delivered; null if it never was. */
export async function deliveredAt(orderId: string): Promise<Date | null> {
  const result = await getDb().execute(sql`
    select max(created_at) as at from order_event
    where order_id = ${orderId} and stage = 'delivered'`);
  const at = (result.rows[0] as { at: string | Date | null } | undefined)?.at;
  return at ? new Date(at) : null;
}

/* ---------- The month ---------- */

export interface MonthOrder {
  id: string;
  number: number;
  totalCentavos: number;
  deliveredAt: Date;
  /** "2026-12": the month it was delivered in (Monterrey). */
  month: string;
  hasBilling: boolean;
  stripePaymentIntentId: string | null;
  /** Its own live invoice. */
  own: {
    id: string;
    status: InvoiceStatus;
    uuid: string | null;
    folio: string | null;
    createdAt: Date;
  } | null;
  /** Its own newest refused attempt, when it has no live one. */
  failed: string | null;
  /** The live factura global it's in. */
  globalId: string | null;
  globalFolio: string | null;
}

/**
 * Orders delivered in the month (Monterrey) that are still delivered (not
 * refunded or moved back), with how each is invoiced.
 */
export function ordersDeliveredIn(month: string): Promise<MonthOrder[]> {
  return ordersDeliveredBetween(month, month);
}

/** The same, for every month from `first` to `last` (inclusive). */
export async function ordersDeliveredBetween(
  first: string,
  last: string,
): Promise<MonthOrder[]> {
  const from = monthRange(first).from;
  const to = monthRange(last).to;
  const result = await getDb().execute(sql`
    select o.id, o.number, o.total_centavos, d.at as delivered_at,
      to_char((d.at at time zone 'UTC') at time zone 'America/Monterrey', 'YYYY-MM') as month,
      o.billing is not null as has_billing, o.stripe_payment_intent_id,
      own.id as own_id, own.status as own_status, own.uuid as own_uuid,
      own.series as own_series, own.folio_number as own_folio_number,
      own.created_at as own_created_at,
      failed.error as failed_error, g.invoice_id as global_id,
      g.series as global_series, g.folio_number as global_folio_number
    from "order" o
    join lateral (
      select max(created_at) as at from order_event
      where order_id = o.id and stage = 'delivered'
    ) d on true
    left join lateral (
      select id, status, uuid, series, folio_number, created_at from invoice
      where order_id = o.id and kind = 'order' and status in ('creating', 'valid')
      limit 1
    ) own on true
    left join lateral (
      select error from invoice
      where order_id = o.id and kind = 'order' and status = 'failed'
      order by created_at desc limit 1
    ) failed on true
    left join lateral (
      select io.invoice_id, i.series, i.folio_number from invoice_order io
      join invoice i on i.id = io.invoice_id
      where io.order_id = o.id and i.status in ('creating', 'valid')
      limit 1
    ) g on true
    where o.status = 'paid' and o.stage = 'delivered'
      and d.at >= ${from.toISOString()} and d.at < ${to.toISOString()}
    order by d.at`);
  return result.rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    const folio = (series: unknown, n: unknown) =>
      folioOf({
        series: (series as string) ?? null,
        folio_number: n == null ? null : Number(n),
      });
    return {
      id: r.id as string,
      number: Number(r.number),
      totalCentavos: Number(r.total_centavos),
      deliveredAt: new Date(r.delivered_at as string),
      month: r.month as string,
      hasBilling: Boolean(r.has_billing),
      stripePaymentIntentId: (r.stripe_payment_intent_id as string) ?? null,
      own: r.own_id
        ? {
            id: r.own_id as string,
            status: r.own_status as InvoiceStatus,
            uuid: (r.own_uuid as string) ?? null,
            folio: folio(r.own_series, r.own_folio_number),
            createdAt: new Date(r.own_created_at as string),
          }
        : null,
      failed: r.own_id ? null : ((r.failed_error as string) ?? null),
      globalId: (r.global_id as string) ?? null,
      globalFolio: r.global_id
        ? folio(r.global_series, r.global_folio_number)
        : null,
    };
  });
}

/** Every month's globals from `first` to `last`, newest first (canceled too). */
export async function globalsBetween(
  first: string,
  last: string,
): Promise<InvoiceRow[]> {
  const rows = await getDb()
    .select()
    .from(invoice)
    .where(
      and(
        eq(invoice.kind, "global"),
        gte(invoice.month, first),
        lte(invoice.month, last),
      ),
    )
    .orderBy(desc(invoice.createdAt));
  return rows.map(asRow);
}

/** The month's valid invoices, own (by delivery month) and global. */
export async function validInvoicesOf(
  month: string,
): Promise<(InvoiceRow & { orderNumber: number | null })[]> {
  const rows = await getDb()
    .select({ invoice, orderNumber: order.number })
    .from(invoice)
    .leftJoin(order, eq(order.id, invoice.orderId))
    .where(and(eq(invoice.month, month), eq(invoice.status, "valid")))
    .orderBy(invoice.createdAt);
  return rows.map((r) => ({ ...asRow(r.invoice), orderNumber: r.orderNumber }));
}

/** The month's globals, newest first (canceled ones too). */
export async function globalsOf(month: string): Promise<InvoiceRow[]> {
  const rows = await getDb()
    .select()
    .from(invoice)
    .where(and(eq(invoice.kind, "global"), eq(invoice.month, month)))
    .orderBy(desc(invoice.createdAt));
  return rows.map(asRow);
}

/**
 * What's waiting to be invoiced, for the admin's warning: each month's
 * delivered orders without an invoice (own or global), split by whether
 * they have billing data. Months are Monterrey's; one statement.
 */
export async function pendingInvoicing(): Promise<
  {
    month: string;
    hasBilling: boolean;
    orders: number;
    totalCentavos: number;
  }[]
> {
  const result = await getDb().execute(sql`
    with delivered as (
      select o.id, o.total_centavos, o.billing is not null as has_billing,
        max(e.created_at) as delivered_at,
        to_char((max(e.created_at) at time zone 'UTC') at time zone 'America/Monterrey', 'YYYY-MM') as month
      from "order" o
      join order_event e on e.order_id = o.id and e.stage = 'delivered'
      where o.status = 'paid' and o.stage = 'delivered'
      group by o.id
    )
    select d.month, d.has_billing, count(*)::int as orders,
      sum(d.total_centavos)::int as total
    from delivered d
    where not exists (
        select 1 from invoice i
        where i.order_id = d.id and i.kind = 'order'
          and i.status in ('creating', 'valid'))
      and not exists (
        select 1 from invoice_order io join invoice i on i.id = io.invoice_id
        where io.order_id = d.id and i.status in ('creating', 'valid'))
      -- Billing data: its invoice is stamped shortly after delivery, so
      -- only a late one counts. Without: only months with no global yet
      -- (one left out of an issued global can't be fixed from here).
      and case when d.has_billing
        then d.delivered_at < now() - interval '2 minutes'
        else not exists (
          select 1 from invoice g
          where g.kind = 'global' and g.month = d.month
            and g.status in ('creating', 'valid'))
        end
    group by d.month, d.has_billing
    order by d.month`);
  return result.rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      month: r.month as string,
      hasBilling: Boolean(r.has_billing),
      orders: Number(r.orders),
      totalCentavos: Number(r.total),
    };
  });
}
