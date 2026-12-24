import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { digitalPresetFrom } from "./configurator/preset";
import { findLaserFormat } from "./laser/formats";
import { LABEL_KINDS, faqItems } from "./label-kinds";
import {
  GENERAL_QUESTIONS,
  USE_PAGES,
  findUsePage,
  designerHrefFor,
  pageFaq,
} from "./label-uses";

describe("use pages", () => {
  it("every use chip has its page, of its own kind, and every page a chip", () => {
    const chips = LABEL_KINDS.flatMap((k) =>
      k.uses.map((u) => ({ kind: k.kind, page: u.page })),
    );
    expect(chips.map((c) => c.page).sort()).toEqual(
      USE_PAGES.map((p) => p.slug).sort(),
    );
    for (const chip of chips)
      expect(findUsePage(chip.page)?.kind, chip.page).toBe(chip.kind);
  });

  it("no page takes the address of a real route", () => {
    const routes = readdirSync(join(__dirname, "../app"), {
      withFileTypes: true,
    })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    for (const page of USE_PAGES) expect(routes).not.toContain(page.slug);
  });

  it("each lead fits a search result", () => {
    for (const page of USE_PAGES)
      expect(page.lead.length, page.slug).toBeLessThanOrEqual(160);
  });

  it("each page says something of its own", () => {
    for (const page of USE_PAGES) {
      expect(page.tips.length, page.slug).toBeGreaterThanOrEqual(3);
      expect(page.faq.length, page.slug).toBeGreaterThanOrEqual(2);
    }
    const leads = new Set(USE_PAGES.map((p) => p.lead));
    expect(leads.size).toBe(USE_PAGES.length);
  });

  it("adds the general questions from the home FAQ", () => {
    const page = USE_PAGES[0];
    const faq = pageFaq(page, faqItems());
    expect(faq.slice(page.faq.length).map((q) => q.question)).toEqual([
      ...GENERAL_QUESTIONS,
    ]);
  });

  it("opens the designer with the page's options", () => {
    for (const page of USE_PAGES) {
      const url = new URL(designerHrefFor(page), "https://x.test");
      const params = Object.fromEntries(url.searchParams);
      if (page.kind === "digital") {
        expect(url.pathname).toBe("/etiquetas-para-productos");
        expect(digitalPresetFrom(params)).toEqual(page.preset);
      } else {
        expect(url.pathname).toBe("/etiquetas-en-hoja");
        expect(findLaserFormat(params.formato)?.id).toBe(page.preset.formatId);
        expect(params.impresion).toBe(
          page.preset.print === "color" ? "color" : "bn",
        );
      }
    }
  });
});
