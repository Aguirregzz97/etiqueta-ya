import { describe, expect, it } from "vitest";
import { CREATE_LABEL_OPTIONS, NAV_LINKS } from "./site";

describe("NAV_LINKS", () => {
  it("is the three flat top-level links, in order", () => {
    expect(NAV_LINKS.map((l) => [l.label, l.href])).toEqual([
      ["Etiqueta digital", "/etiquetas-digitales"],
      ["Etiqueta láser", "/etiquetas-laser"],
      ["Tienda", "/tienda"],
    ]);
    expect(new Set(NAV_LINKS.map((l) => l.href)).size).toBe(NAV_LINKS.length);
  });
});

describe("CREATE_LABEL_OPTIONS", () => {
  it("offers both designers, each also a navbar link", () => {
    expect(CREATE_LABEL_OPTIONS.map((o) => [o.kind, o.href])).toEqual([
      ["digital", "/etiquetas-digitales"],
      ["laser", "/etiquetas-laser"],
    ]);
    // Same entries as the navbar links, so their text can't drift apart.
    for (const o of CREATE_LABEL_OPTIONS) expect(NAV_LINKS).toContain(o);
  });
});
