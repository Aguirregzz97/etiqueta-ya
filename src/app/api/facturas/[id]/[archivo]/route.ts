// An invoice's PDF or XML (`factura.pdf`, `factura.xml`), from Facturapi.
// Staff: any invoice. Customers: their order's own invoice, from the
// browser that placed it or the email's signed link (?t=). 404 otherwise.
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import { getRequester } from "@/lib/design-files/server";
import { invoiceFileBase } from "@/lib/invoicing/email";
import { invoiceFile } from "@/lib/invoicing/facturapi";
import { folioOf } from "@/lib/invoicing/issue";
import { monthText } from "@/lib/invoicing/period";
import { getInvoiceRow } from "@/lib/invoicing/server";
import {
  findOrderForLink,
  findOrderForRequester,
  getOrder,
} from "@/lib/orders/server";
import { orderLabel } from "@/lib/orders/types";

const notFound = () => new Response(null, { status: 404 });

const TYPES = {
  "factura.pdf": { kind: "pdf", type: "application/pdf" },
  "factura.xml": { kind: "xml", type: "application/xml" },
} as const;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; archivo: string }> },
): Promise<Response> {
  const { id, archivo } = await params;
  const file = TYPES[archivo as keyof typeof TYPES];
  if (!file) return notFound();
  try {
    const row = await getInvoiceRow(id);
    if (
      !row?.facturapiId ||
      (row.status !== "valid" && row.status !== "canceled")
    )
      return notFound();
    const staff = await getStaff();
    let name: string;
    if (row.kind === "global") {
      if (!staff) return notFound();
      name = `Factura global ${monthText(row.month)}`;
    } else {
      if (!row.orderId) return notFound();
      const token = new URL(request.url).searchParams.get("t");
      const order = staff
        ? await getOrder(row.orderId)
        : ((await findOrderForRequester(row.orderId, await getRequester())) ??
          (await findOrderForLink(row.orderId, token)));
      if (!order) return notFound();
      name = invoiceFileBase(
        orderLabel(order.number),
        folioOf({ series: row.series, folio_number: row.folioNumber }),
      );
    }
    const bytes = await invoiceFile(row.facturapiId, file.kind);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": file.type,
        "Content-Disposition": contentDisposition(
          `${name}${row.status === "canceled" ? " (cancelada)" : ""}.${file.kind}`,
        ),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("invoicing: file download failed:", error);
    return new Response(null, { status: 502 });
  }
}
