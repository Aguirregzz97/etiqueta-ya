// The design thumbnail of a paid order's line, for emails: email clients
// can't sign in, so the order's link token (the one in "Ver mi pedido")
// stands in. Anything else is 404.
import { parseImageDataUrl } from "@/lib/design-files/data-url";
import { verifyOrderToken } from "@/lib/orders/order-token";
import { getLineThumbnail } from "@/lib/orders/server";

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
    return new Response(image.bytes, {
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("orders: email thumbnail failed:", error);
    return notFound();
  }
}
