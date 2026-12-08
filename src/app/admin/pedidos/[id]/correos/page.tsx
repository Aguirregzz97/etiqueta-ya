import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/admin/staff";
import { getAdminOrder } from "@/lib/orders/admin";
import { previewEmails } from "@/lib/orders/email-preview";
import { orderLabel } from "@/lib/orders/types";
import { siteOrigin } from "@/lib/stripe/server";

export const metadata: Metadata = { title: "Correos del pedido · EtiquetaYa" };

/** Every email of an order, rendered as sent. Staff only; sends nothing. */
export default async function OrderEmailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const found = await getAdminOrder(id);
  if (!found) notFound();
  const { order } = found;
  const emails = await previewEmails(order, await siteOrigin());
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={`/admin/pedidos/${order.id}`}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          {orderLabel(order.number)}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Correos del pedido {orderLabel(order.number)}
        </h1>
        <p className="text-muted-foreground">Vista previa: no se envía nada.</p>
      </div>
      {emails.map((email) => (
        <section key={email.name} className="space-y-2">
          <h2 className="text-lg font-semibold">{email.name}</h2>
          <p className="text-muted-foreground text-sm">
            Asunto: <span className="text-foreground">{email.subject}</span>
          </p>
          <iframe
            title={email.name}
            srcDoc={email.html}
            // No scripts, and links don't navigate the admin page.
            sandbox=""
            className="h-[900px] w-full rounded-xl border bg-white"
          />
        </section>
      ))}
    </div>
  );
}
