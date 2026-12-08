import { describe, expect, it } from "vitest";
import { isProduction, siteUrl } from "./site-url";

describe("siteUrl", () => {
  it("is the production domain in production", () => {
    expect(
      siteUrl({
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: "etiquetaya.com",
        VERCEL_URL: "x.vercel.app",
      }),
    ).toBe("https://etiquetaya.com");
  });

  it("is the deployment's own address in previews", () => {
    expect(siteUrl({ VERCEL_ENV: "preview", VERCEL_URL: "x.vercel.app" })).toBe(
      "https://x.vercel.app",
    );
  });

  it("is localhost without Vercel", () => {
    expect(siteUrl({})).toBe("http://localhost:3000");
  });

  it("knows production", () => {
    expect(isProduction({ VERCEL_ENV: "production" })).toBe(true);
    expect(isProduction({ VERCEL_ENV: "preview" })).toBe(false);
    expect(isProduction({})).toBe(false);
  });
});
