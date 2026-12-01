import { describe, expect, it, vi } from "vitest";
import { FALLBACK_MXN_PER_USD } from "@/lib/configurator/pricing-config";
import { BANXICO_FIX_URL, getUsdMxnRate } from "./banxico";

const fallback = {
  mxnPerUsd: FALLBACK_MXN_PER_USD,
  source: "fallback",
  date: null,
};

const banxicoBody = (dato: string) => ({
  bmx: {
    series: [{ idSerie: "SF43718", datos: [{ fecha: "30/11/2026", dato }] }],
  },
});

const respond = (body: unknown, status = 200) =>
  vi.fn(
    async () =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status,
      }),
  );

describe("getUsdMxnRate", () => {
  it("reads the FIX rate and date", async () => {
    const fetchImpl = respond(banxicoBody("19.7268"));
    await expect(getUsdMxnRate(fetchImpl, "token-123")).resolves.toEqual({
      mxnPerUsd: 19.7268,
      source: "banxico",
      date: "30/11/2026",
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(BANXICO_FIX_URL);
    expect(new Headers(init.headers).get("Bmx-Token")).toBe("token-123");
    expect(
      (init as RequestInit & { next?: { revalidate?: number } }).next
        ?.revalidate,
    ).toBe(43200);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("falls back without a token and does not call Banxico", async () => {
    const fetchImpl = respond(banxicoBody("19.7268"));
    await expect(getUsdMxnRate(fetchImpl, undefined)).resolves.toEqual(
      fallback,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ["an error status", respond(banxicoBody("19.7268"), 500)],
    ["invalid JSON", respond("not json")],
    ["an unexpected shape", respond({ bmx: { series: [] } })],
    ["a non-numeric value", respond(banxicoBody("N/E"))],
    ["a non-positive value", respond(banxicoBody("0"))],
    [
      "a timeout",
      vi.fn(async () => {
        throw new DOMException("signal timed out", "TimeoutError");
      }),
    ],
    [
      "a network failure",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    ],
  ])("falls back on %s", async (_, fetchImpl) => {
    await expect(getUsdMxnRate(fetchImpl, "token-123")).resolves.toEqual(
      fallback,
    );
  });
});
