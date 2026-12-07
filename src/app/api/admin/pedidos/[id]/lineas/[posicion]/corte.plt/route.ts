// The cut file (Shark SD / AIDCut .plt) for one digital-label line. Staff only.
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import { buildCutFile } from "@/lib/print/cut-file";
import { printLayout } from "@/lib/print/line-layout";
import { digitalForLine } from "@/lib/print/print-spec";
import { getPrintSource } from "@/lib/print/server";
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
    const plt = buildCutFile(source.name, layout, source.config);
    return new Response(plt, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": contentDisposition(`${source.name}.plt`),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("print: cut file failed:", error);
    return new Response(null, { status: 500 });
  }
}
