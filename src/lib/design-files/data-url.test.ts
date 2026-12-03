import { describe, expect, it } from "vitest";
import { contentDisposition, parseImageDataUrl } from "./data-url";

describe("parseImageDataUrl", () => {
  it("decodes a base64 image data URL", () => {
    const parsed = parseImageDataUrl("data:image/webp;base64,AAEC");
    expect(parsed?.contentType).toBe("image/webp");
    expect(Array.from(parsed?.bytes ?? [])).toEqual([0, 1, 2]);
  });
  it("rejects anything else", () => {
    expect(parseImageDataUrl("data:text/html;base64,AAEC")).toBeNull();
    expect(parseImageDataUrl("javascript:alert(1)")).toBeNull();
    expect(parseImageDataUrl("data:image/svg+xml;base64,AAEC")).toBeNull();
  });
});

describe("contentDisposition", () => {
  it("always downloads, with an ASCII fallback and a UTF-8 name", () => {
    expect(contentDisposition("logo café.pdf")).toBe(
      `attachment; filename="logo cafe.pdf"; filename*=UTF-8''logo%20caf%C3%A9.pdf`,
    );
    expect(contentDisposition("O'Brien (final).pdf")).toContain(
      "filename*=UTF-8''O%27Brien%20%28final%29.pdf",
    );
    expect(contentDisposition('a"b.pdf')).toContain('filename="a_b.pdf"');
  });
});
