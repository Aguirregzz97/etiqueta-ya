// The laser label print file (one letter sheet, design in every label) for
// one laser-label line. Staff only.
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import {
  findLaserFormat,
  laserFormats,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { buildLaserSheetPdf } from "@/lib/print/laser-sheet-pdf";
import { placeable } from "@/lib/print/placeable";
import { laserForLine } from "@/lib/print/print-spec";
import { getLaserPrintSource, readDesignBytes } from "@/lib/print/server";
import { getSettings } from "@/lib/settings/server";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; posicion: string }> },
): Promise<Response> {
  if (!(await getStaff())) return notFound();
  const { id, posicion } = await params;
  try {
    const source = await getLaserPrintSource(id, posicion);
    // A retired format can't be laid out any more.
    if (!source || !findLaserFormat(source.config.formatId)) return notFound();
    const formatId = source.config.formatId as LaserFormatId;
    const { settings } = await getSettings();
    const { laser } = laserForLine(settings.laser, formatId, source.printSpec);
    const format = laserFormats(laser).find((f) => f.id === formatId)!;
    // Only designs the file can place are worth downloading.
    const bytes =
      source.design && placeable(source.design.format)
        ? await readDesignBytes(source.design.pathname)
        : null;
    if (source.design && !bytes && placeable(source.design.format)) {
      return new Response(
        "No pudimos leer el diseño de este pedido. Intenta de nuevo en un momento.",
        {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        },
      );
    }
    const pdf = await buildLaserSheetPdf({
      format,
      fit: source.config.fit,
      design:
        source.design && bytes ? { format: source.design.format, bytes } : null,
    });
    const print = source.config.print === "bw" ? "BN" : "Color";
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition(
          `${source.name} ${print}.pdf`,
        ),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("print: laser sheet failed:", error);
    return new Response(null, { status: 500 });
  }
}
