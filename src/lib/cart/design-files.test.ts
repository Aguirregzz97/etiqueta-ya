import { describe, expect, it } from "vitest";
import {
  DESIGN_CONTENT_TYPES,
  isDesignFilePathname,
  isDesignPathname,
  mediaTypeMatches,
} from "./design-files";

describe("isDesignPathname", () => {
  it("accepts the configurator's formats under designs/", () => {
    expect(isDesignPathname(`designs/${crypto.randomUUID()}.pdf`)).toBe(true);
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

describe("isDesignFilePathname", () => {
  it("matches only designs/<uuid>.<ext>", () => {
    expect(isDesignFilePathname(`designs/${crypto.randomUUID()}.pdf`)).toBe(
      true,
    );
    expect(isDesignFilePathname("designs/logo-AbC123.pdf")).toBe(false);
  });
});

describe("mediaTypeMatches", () => {
  it("ignores parameters and case", () => {
    expect(mediaTypeMatches("application/pdf", "application/pdf")).toBe(true);
    expect(
      mediaTypeMatches("application/pdf; charset=utf-8", "application/pdf"),
    ).toBe(true);
    expect(mediaTypeMatches("Image/PNG", "image/png")).toBe(true);
  });
  it("rejects a different type", () => {
    expect(mediaTypeMatches("image/svg+xml", "image/png")).toBe(false);
    expect(mediaTypeMatches("", "application/pdf")).toBe(false);
  });
});
