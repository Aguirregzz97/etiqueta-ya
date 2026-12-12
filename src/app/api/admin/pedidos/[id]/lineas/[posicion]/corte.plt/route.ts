// The cut file (Shark SD / AIDCut .plt) for one digital-label line. Staff
// only. `?ajuste=N` cuts staff's saved correction N (its space between
// labels), matching planilla.pdf with the same `?ajuste=N`.
import { getStaff } from "@/lib/admin/staff";
import { contentDisposition } from "@/lib/design-files/data-url";
import { buildCutFile } from "@/lib/print/cut-file";
import { planillaVersion, versionParam } from "@/lib/print/planilla-version";
import { getPrintSource } from "@/lib/print/server";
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
    const name = `${source.name}${version ? ` ajuste ${version}` : ""}`;
    const plt = buildCutFile(name, planilla.layout, source.config);
    return new Response(plt, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": contentDisposition(`${name}.plt`),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("print: cut file failed:", error);
    return new Response(null, { status: 500 });
  }
}
