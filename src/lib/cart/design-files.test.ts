import { describe, expect, it } from "vitest";
import {
  DESIGN_CONTENT_TYPES,
  designPathname,
  isDesignPathname,
} from "./design-files";

describe("designPathname", () => {
  it("puts a safe name under designs/", () => {
    expect(designPathname("Logo Café (final).PDF")).toBe(
      "designs/Logo-Cafe-final-.PDF",
    );
    expect(designPathname("diseño.png")).toBe("designs/diseno.png");
  });
  it("collapses dot runs so the route accepts the name", () => {
    expect(designPathname("logo final..pdf")).toBe("designs/logo-final.pdf");
    const path = designPathname("a...b....pdf");
    expect(path).toBe("designs/a.b.pdf");
    expect(isDesignPathname(designPathname("logo final..pdf"))).toBe(true);
  });
  it("keeps the extension of very long names", () => {
    const path = designPathname(`${"a".repeat(300)}.svg`);
    expect(path.endsWith(".svg")).toBe(true);
    expect(path.length).toBeLessThanOrEqual("designs/".length + 100);
  });
});

describe("isDesignPathname", () => {
  it("accepts the configurator's formats under designs/", () => {
    for (const ext of ["pdf", "ai", "png", "jpg", "jpeg", "svg", "cdr"]) {
      expect(isDesignPathname(`designs/x.${ext}`)).toBe(true);
    }
  });
  it("rejects other folders, traversal and other formats", () => {
    expect(isDesignPathname("other/x.pdf")).toBe(false);
    expect(isDesignPathname("designs/../x.pdf")).toBe(false);
    expect(isDesignPathname("designs/x.exe")).toBe(false);
    expect(isDesignPathname("designs/sub/x.pdf")).toBe(false);
  });
});

describe("DESIGN_CONTENT_TYPES", () => {
  it("has a type for every format", () => {
    expect(Object.keys(DESIGN_CONTENT_TYPES).sort()).toEqual([
      "ai",
      "cdr",
      "jpg",
      "pdf",
      "png",
      "svg",
    ]);
  });
});
