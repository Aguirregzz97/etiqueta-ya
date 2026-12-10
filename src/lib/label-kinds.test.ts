import { describe, expect, it } from "vitest";
import { KIND_EDIT_PATH } from "./cart/kinds";
import { LABEL_KINDS, faqItems, labelKind } from "./label-kinds";

describe("LABEL_KINDS", () => {
  it("describes productos then hoja carta, at their new addresses", () => {
    expect(LABEL_KINDS.map((k) => [k.kind, k.name, k.href])).toEqual([
      ["digital", "Etiquetas para productos", "/etiquetas-para-productos"],
      ["laser", "Etiquetas en hoja carta", "/etiquetas-en-hoja"],
    ]);
  });

  it("gives each kind uses, three steps and a link to the other", () => {
    for (const k of LABEL_KINDS) {
      expect(k.uses.length).toBeGreaterThanOrEqual(5);
      expect(k.steps).toHaveLength(3);
      expect(k.other.link).toBe(
        LABEL_KINDS.find((o) => o.kind !== k.kind)!.href,
      );
    }
  });

  it("edits each kind's cart lines on its page", () => {
    expect(KIND_EDIT_PATH["digital-label"]).toBe(labelKind("digital").href);
    expect(KIND_EDIT_PATH["laser-label"]).toBe(labelKind("laser").href);
  });

  it("finds a kind by id", () => {
    expect(labelKind("laser").name).toBe("Etiquetas en hoja carta");
  });
});

describe("faqItems", () => {
  it("answers the seven questions, with shipping, times and card safety", () => {
    const items = faqItems();
    expect(items).toHaveLength(7);
    const text = items.map((i) => i.answer).join(" ");
    expect(text).toContain("con tu dirección");
    expect(text).toContain("nunca los ve ni los guarda");
    expect(text).toContain("3 días hábiles");
    expect(text).toContain("congelador");
    expect(text).toContain("láser o de tinta");
  });
});
