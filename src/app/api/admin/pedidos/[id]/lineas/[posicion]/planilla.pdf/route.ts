// The planilla print file (PDF with marks) for one digital-label line.
// Staff only. `?ajuste=N` builds staff's saved correction N (space between
// labels and bleed) instead of the original; its cut file is corte.plt with
// the same `?ajuste=N`.
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import { placeable } from "@/lib/print/placeable";
import { planillaVersion, versionParam } from "@/lib/print/planilla-version";
import { buildPlanillaPdf } from "@/lib/print/planilla-pdf";
import { getPrintSource, readDesignBytes } from "@/lib/print/server";
import { getSettings } from "@/lib/settings/server";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; posicion: string }> },
): Promise<Response> {
  if (!(await getStaff())) return notFound();
  const { id, posicion } = await params;
  const version = versionParam(request);
  if (Number.isNaN(version)) return notFound();
  try {
    const source = await getPrintSource(id, posicion);
    if (!source) return notFound();
    const { settings } = await getSettings();
    const planilla = await planillaVersion(
      id,
      posicion,
      source,
      settings.digital,
      version,
    );
    if (!planilla) return notFound();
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
      layout: planilla.layout,
      config: source.config,
      bleedIn: planilla.bleedIn,
      design:
        source.design && bytes
          ? {
              format: source.design.format,
              bytes,
              pdfBox: source.design.pdfBox,
            }
          : null,
    });
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(
          `${source.name}${version ? ` ajuste ${version}` : ""}.pdf`,
        ),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("print: planilla failed:", error);
    return new Response(null, { status: 500 });
  }
}
