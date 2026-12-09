import { describe, expect, it } from "vitest";
import { analyticsUrl } from "./analytics-url";

describe("analyticsUrl", () => {
  it("drops every query string", () => {
    expect(
      analyticsUrl("https://etiquetaya.com/etiquetas-en-hoja?editar=abc&x=1"),
    ).toBe("https://etiquetaya.com/etiquetas-en-hoja");
  });
  it("never sends an order's id or link token", () => {
    expect(
      analyticsUrl(
        "https://etiquetaya.com/pedido/0b6f7c1e-0000-4000-8000-000000000001?t=secret",
      ),
    ).toBe("https://etiquetaya.com/pedido");
  });
  it("skips staff pages", () => {
    expect(analyticsUrl("https://etiquetaya.com/admin")).toBeNull();
    expect(analyticsUrl("https://etiquetaya.com/admin/pedidos/x")).toBeNull();
  });
  it("keeps ordinary pages and ignores what it can't read", () => {
    expect(analyticsUrl("https://etiquetaya.com/")).toBe(
      "https://etiquetaya.com/",
    );
    expect(analyticsUrl("not a url")).toBeNull();
  });
});
