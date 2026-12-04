import { describe, expect, it } from "vitest";
import { CREATE_LABEL_HREF, NAV_LINKS } from "./site";

describe("NAV_LINKS", () => {
  it("is the three flat top-level links, in order", () => {
    expect(NAV_LINKS.map((l) => [l.label, l.href])).toEqual([
      ["Etiqueta digital", "/etiquetas-digitales"],
      ["Etiqueta láser", "/etiquetas-laser"],
      ["Tienda", "/tienda"],
    ]);
    expect(new Set(NAV_LINKS.map((l) => l.href)).size).toBe(NAV_LINKS.length);
  });

  it("has no tags and sends Crear etiqueta to the designer", () => {
    expect(NAV_LINKS.every((l) => l.tag === undefined)).toBe(true);
    expect(CREATE_LABEL_HREF).toBe("/etiquetas-digitales");
  });
});
