// The planilla print file (PDF with marks) for one digital-label line.
// Staff only.
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import { printLayout } from "@/lib/print/line-layout";
import { digitalForLine } from "@/lib/print/print-spec";
import { placeable } from "@/lib/print/placeable";
import { buildPlanillaPdf } from "@/lib/print/planilla-pdf";
import { getPrintSource, readDesignBytes } from "@/lib/print/server";
import { getSettings } from "@/lib/settings/server";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; posicion: string }> },
): Promise<Response> {
  if (!(await getStaff())) return notFound();
  const { id, posicion } = await params;
  try {
    const source = await getPrintSource(id, posicion);
    if (!source) return notFound();
    const { settings } = await getSettings();
    const { digital } = digitalForLine(settings.digital, source.printSpec);
    const layout = printLayout(source.config, digital);
    if (layout.perSheet === 0) return notFound();
    // Only designs the file can place are worth downloading.
    const bytes =
      source.design && placeable(source.design.format)
        ? await readDesignBytes(source.design.pathname)
        : null;
    // A design we could place but couldn't read: say so instead of a sheet
    // of placeholders that might get printed.
    if (source.design && !bytes && placeable(source.design.format)) {
      return new Response(
        "No pudimos leer el diseño de este pedido. Intenta de nuevo en un momento.",
        {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        },
      );
    }
    const pdf = await buildPlanillaPdf({
      layout,
      config: source.config,
      bleedIn: settings.digital.bleedMm / 25.4,
      design:
        source.design && bytes ? { format: source.design.format, bytes } : null,
    });
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(`${source.name}.pdf`),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("print: planilla failed:", error);
    return new Response(null, { status: 500 });
  }
}
