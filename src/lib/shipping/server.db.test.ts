// quoteShipping's outcomes without calling Envia (server-only module, so it
// runs in the db config; it touches no database).
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { quoteShipping } from "./server";

const lines = [
  {
    kind: "catalog",
    config: { slug: "hojas-laser", variantId: "x", packSheets: 100 },
    quantity: 1,
  },
];
const token = process.env.ENVIA_API_TOKEN;

afterEach(() => {
  vi.unstubAllGlobals();
  process.env.ENVIA_API_TOKEN = token;
});

describe("quoteShipping", () => {
  it("has no price without Envia configured: unavailable, never a default", async () => {
    delete process.env.ENVIA_API_TOKEN;
    expect(await quoteShipping(lines, "06700", DEFAULT_SETTINGS)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("is unavailable when Envia doesn't answer", async () => {
    process.env.ENVIA_API_TOKEN = "test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    // A postal code no other test caches.
    expect(await quoteShipping(lines, "11000", DEFAULT_SETTINGS)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it("refuses a malformed postal code before asking anyone", async () => {
    expect(await quoteShipping(lines, "640", DEFAULT_SETTINGS)).toEqual({
      ok: false,
      error: "postal-code",
    });
  });

  it("charges nothing when nothing ships", async () => {
    const software = [
      {
        kind: "catalog",
        config: { slug: "software", variantId: "x" },
        quantity: 1,
      },
    ];
    const r = await quoteShipping(software, "06700", DEFAULT_SETTINGS);
    expect(r.ok && r.quote).toMatchObject({
      source: "none",
      choices: [{ mxn: 0 }],
    });
  });
});
