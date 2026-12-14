// A month's valid invoices (own and global) in one ZIP, for the accountant:
// `?tipo=todo` (PDF + XML, the default), `pdf` or `xml`. Staff only (404
// for everyone else, like every admin file). Files come from Facturapi a
// few at a time.
import { zipSync } from "fflate";
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import { invoiceFileBase } from "@/lib/invoicing/email";
import { facturapiConfigured, invoiceFile } from "@/lib/invoicing/facturapi";
import { folioOf } from "@/lib/invoicing/folio";
import { MONTH_PATTERN, monthText } from "@/lib/invoicing/period";
import { validInvoicesOf } from "@/lib/invoicing/server";
import { orderLabel } from "@/lib/orders/types";

export const maxDuration = 300;

const notFound = () => new Response(null, { status: 404 });
const KINDS = {
  todo: ["pdf", "xml"],
  pdf: ["pdf"],
  xml: ["xml"],
} as const;
const AT_ONCE = 4;

/** One file from Facturapi, asked twice before giving up (null). */
async function fileWithRetry(job: {
  id: string;
  kind: "pdf" | "xml";
  name: string;
}): Promise<Uint8Array | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await invoiceFile(job.id, job.kind);
    } catch (error) {
      console.warn(`invoicing: zip file failed (${job.name}):`, error);
    }
  }
  return null;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ mes: string }> },
): Promise<Response> {
  const { mes } = await params;
  if (!(await getStaff()) || !facturapiConfigured() || !MONTH_PATTERN.test(mes))
    return notFound();
  const tipo = new URL(request.url).searchParams.get("tipo") ?? "todo";
  const kinds = KINDS[tipo as keyof typeof KINDS];
  if (!kinds) return notFound();
  try {
    const invoices = (await validInvoicesOf(mes)).filter((i) => i.facturapiId);
    if (invoices.length === 0) return notFound();
    const jobs = invoices.flatMap((i) => {
      const folio = folioOf({ series: i.series, folio_number: i.folioNumber });
      const base =
        i.kind === "global"
          ? `Factura global ${monthText(i.month)}${folio ? ` ${folio}` : ""}`
          : invoiceFileBase(
              i.orderNumber === null ? "Pedido" : orderLabel(i.orderNumber),
              folio,
            );
      return kinds.map((kind) => ({
        id: i.facturapiId!,
        kind,
        name: `${base}.${kind}`,
      }));
    });
    const files: Record<string, Uint8Array> = {};
    const missing: string[] = [];
    for (let n = 0; n < jobs.length; n += AT_ONCE) {
      const batch = jobs.slice(n, n + AT_ONCE);
      const bytes = await Promise.all(batch.map((j) => fileWithRetry(j)));
      batch.forEach((j, k) => {
        const got = bytes[k];
        if (!got) return void missing.push(j.name);
        // Two invoices can't share a folio, but never drop a file.
        let name = j.name;
        for (let c = 2; name in files; c++)
          name = j.name.replace(/(\.\w+)$/, ` (${c})$1`);
        files[name] = got;
      });
    }
    if (Object.keys(files).length === 0) throw new Error("no file downloaded");
    // One slow answer from Facturapi shouldn't cost the whole month: the
    // ZIP says which files are missing.
    if (missing.length > 0)
      files["Faltan archivos.txt"] = new TextEncoder().encode(
        [
          "Facturapi no entregó estos archivos; vuelve a descargar el ZIP en un momento",
          "o descárgalos uno por uno en el panel:",
          "",
          ...missing,
          "",
        ].join("\r\n"),
      );
    const zip = zipSync(files, { level: 6 });
    const label = tipo === "todo" ? "" : ` ${tipo.toUpperCase()}`;
    return new Response(Buffer.from(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": contentDisposition(
          `Facturas ${monthText(mes)}${label}.zip`,
        ),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("invoicing: month zip failed:", error);
    return new Response(null, { status: 502 });
  }
}
