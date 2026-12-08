// The design thumbnail of a paid order's line, for emails: email clients
// can't sign in, so the order's link token (the one in "Ver mi pedido")
// stands in. Anything else is 404. Always a PNG (classic Outlook can't show
// the WebP thumbnails are stored as), at most 128 px for sharp 64 px images.
import sharp from "sharp";
import { parseImageDataUrl } from "@/lib/design-files/data-url";
import { verifyOrderToken } from "@/lib/orders/order-token";
import { getLineThumbnail } from "@/lib/orders/server";

export const runtime = "nodejs";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; posicion: string }> },
): Promise<Response> {
  const { id, posicion } = await params;
  const secret = process.env.BETTER_AUTH_SECRET;
  const token = new URL(request.url).searchParams.get("t");
  if (
    !secret ||
    !/^\d{1,3}$/.test(posicion) ||
    !verifyOrderToken(id, token, secret)
  ) {
    return notFound();
  }
  try {
    const thumbnail = await getLineThumbnail(id, Number(posicion));
    const image = thumbnail ? parseImageDataUrl(thumbnail) : null;
    if (!image) return notFound();
    const png = await sharp(image.bytes)
      .resize(128, 128, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("orders: email thumbnail failed:", error);
    return notFound();
  }
}
