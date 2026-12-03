const DATA_URL = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/;

/** A stored thumbnail as bytes; only WebP/PNG/JPEG (never SVG or HTML). */
export function parseImageDataUrl(
  url: string,
): { contentType: string; bytes: Uint8Array<ArrayBuffer> } | null {
  const match = DATA_URL.exec(url);
  if (!match) return null;
  return {
    contentType: match[1],
    bytes: new Uint8Array(Array.from(atob(match[2]), (c) => c.charCodeAt(0))),
  };
}

/** encodeURIComponent plus the characters RFC 5987 doesn't allow unescaped. */
function rfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/** `attachment` with an ASCII fallback name and the exact UTF-8 name. */
export function contentDisposition(fileName: string): string {
  const ascii = fileName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${rfc5987(fileName)}`;
}
