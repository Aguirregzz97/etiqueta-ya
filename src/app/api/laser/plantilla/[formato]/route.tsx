import { ImageResponse } from "next/og";
import { findLaserFormat, formatInches } from "@/lib/laser/formats";
import { labelTemplatePdf } from "@/lib/laser/template";

const DPI = 300;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ formato: string }> },
) {
  const { formato } = await params;
  const format = findLaserFormat(formato);
  if (!format) return new Response("Not found", { status: 404 });
  const type = new URL(request.url).searchParams.get("tipo");
  const name = `plantilla-${format.id}`;
  if (type !== "png") {
    return new Response(labelTemplatePdf(format), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}.pdf"`,
      },
    });
  }
  const width = Math.round(format.labelWidthIn * DPI);
  const height = Math.round(format.labelHeightIn * DPI);
  const safe = Math.round(DPI / 16);
  const response = new ImageResponse(
    <div
      style={{
        width,
        height,
        display: "flex",
        background: "#ffffff",
        border: "2px solid #9aa0ad",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: safe,
          top: safe,
          right: safe,
          bottom: safe,
          border: "3px dashed #4351d8",
          display: "flex",
          alignItems: "flex-end",
          padding: 8,
          color: "#6b7184",
          fontSize: Math.max(16, Math.min(48, height / 12)),
        }}
      >
        {`Plantilla ${formatInches(format.labelWidthIn)} × ${formatInches(format.labelHeightIn)} in · área segura punteada`}
      </div>
    </div>,
    { width, height },
  );
  response.headers.set(
    "Content-Disposition",
    `attachment; filename="${name}.png"`,
  );
  return response;
}
