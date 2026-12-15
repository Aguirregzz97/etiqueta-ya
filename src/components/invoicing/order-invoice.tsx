"use client";

import { DownloadIcon, ReceiptTextIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { requestOrderInvoice } from "@/lib/invoicing/actions";
import type { BillingData } from "@/lib/invoicing/billing";
import { cn } from "@/lib/utils";
import { BillingForm } from "./billing-form";

/** What the order page knows about the order's invoice. */
export type OrderInvoiceView =
  /** Stamped: download it. */
  | { kind: "issued"; invoiceId: string; folio: string | null }
  /** Being stamped right now. */
  | { kind: "creating" }
  /** Data given: invoiced on delivery (or being reviewed after a failure). */
  | { kind: "waiting"; rfc: string; legalName: string; delivered: boolean }
  /** In the month's factura global already: only staff can help. */
  | { kind: "global" }
  /** Not asked for: the customer can (delivered: until `until` ends). */
  | { kind: "ask"; until: string | null }
  /** Not asked for, and its delivery month closed: only staff can help. */
  | { kind: "closed"; month: string };

/** /pedido/[id] → "Factura". */
export function OrderInvoice({
  orderId,
  token,
  view,
  prefill,
  emailPlaceholder,
}: {
  orderId: string;
  /** The email link's token, so the action and downloads work there too. */
  token: string | null;
  view: OrderInvoiceView;
  /** The signed-in customer's saved data, or the order's. */
  prefill: BillingData;
  emailPlaceholder: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const q = token ? `?t=${encodeURIComponent(token)}` : "";

  let body: React.ReactNode;
  if (view.kind === "issued")
    body = (
      <>
        <p className="text-muted-foreground text-sm">
          Tu factura{view.folio ? ` ${view.folio}` : ""} está lista. También te
          la enviamos por correo.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/facturas/${view.invoiceId}/factura.pdf${q}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            data-testid="invoice-pdf"
          >
            <DownloadIcon data-icon="inline-start" />
            PDF
          </a>
          <a
            href={`/api/facturas/${view.invoiceId}/factura.xml${q}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            data-testid="invoice-xml"
          >
            <DownloadIcon data-icon="inline-start" />
            XML
          </a>
        </div>
      </>
    );
  else if (view.kind === "creating")
    body = (
      <p className="text-muted-foreground text-sm">
        Estamos generando tu factura. Te llegará por correo.
      </p>
    );
  else if (view.kind === "global")
    body = (
      <p className="text-muted-foreground text-sm">
        Este pedido ya se incluyó en la factura global del mes. Si necesitas
        factura a tu nombre, escríbenos.
      </p>
    );
  else if (view.kind === "closed")
    body = (
      <p className="text-muted-foreground text-sm" data-testid="invoice-closed">
        Las facturas se piden dentro del mes en que entregamos el pedido, y{" "}
        {view.month} ya cerró. Si necesitas factura, escríbenos y lo revisamos.
      </p>
    );
  else if (view.kind === "waiting" && !open)
    body = (
      <>
        <p className="text-sm" data-testid="invoice-waiting">
          <span className="text-muted-foreground">
            {view.delivered
              ? "Estamos revisando tu factura a nombre de "
              : "Te enviaremos la factura cuando entreguemos tu pedido, a nombre de "}
          </span>
          <span className="font-medium">
            {view.legalName} ({view.rfc})
          </span>
          .
        </p>
        {view.delivered ? null : (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            Cambiar datos
          </Button>
        )}
      </>
    );
  else if (!open)
    body = (
      <>
        <p className="text-muted-foreground text-sm">
          {view.kind === "ask" && view.until
            ? `Si necesitas factura, déjanos tus datos fiscales y te la enviamos por correo al momento. Puedes pedirla hasta el fin de ${view.until}.`
            : "Si necesitas factura, déjanos tus datos fiscales y te la enviamos al entregar tu pedido."}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          data-testid="invoice-ask"
        >
          <ReceiptTextIcon data-icon="inline-start" />
          Necesito factura
        </Button>
      </>
    );
  else
    body = (
      <BillingForm
        initial={prefill}
        emailPlaceholder={emailPlaceholder}
        submitLabel="Pedir factura"
        onSubmit={(data) =>
          requestOrderInvoice({ orderId, token: token ?? undefined }, data)
        }
        onDone={(message) => {
          setOpen(false);
          setDone(message ?? null);
          router.refresh();
        }}
        secondary={
          <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
        }
      />
    );

  return (
    <section
      className={cn("bg-card space-y-3 rounded-2xl border p-5")}
      data-testid="order-invoice"
    >
      <h2 className="font-semibold">Factura</h2>
      {done ? (
        <p
          className="text-sm text-emerald-700 dark:text-emerald-400"
          role="status"
        >
          {done}
        </p>
      ) : null}
      {body}
    </section>
  );
}
