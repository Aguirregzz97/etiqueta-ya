import { findUsableDesignFile, getRequester } from "@/lib/design-files/server";
import { parseImageDataUrl } from "@/lib/design-files/data-url";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  try {
    const row = await findUsableDesignFile(id, await getRequester());
    const image = row?.thumbnail ? parseImageDataUrl(row.thumbnail) : null;
    if (!image) return notFound();
    return new Response(image.bytes, {
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("design-files: thumbnail failed:", error);
    return notFound();
  }
}
