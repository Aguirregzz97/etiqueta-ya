// How Envia's answers are read: only an explicit refusal means "nothing
// happened"; server errors are an unknown result (a label may exist).
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnviaError, cancelLabel } from "./envia";

const token = process.env.ENVIA_API_TOKEN;
afterEach(() => {
  vi.unstubAllGlobals();
  process.env.ENVIA_API_TOKEN = token;
});

const answer = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(typeof body === "string" ? body : JSON.stringify(body), {
          status,
        }),
    ),
  );
const cancel = () => cancelLabel({ carrier: "estafeta", trackingNumber: "x" });

describe("Envia answers", () => {
  it("a refusal is an EnviaError with Envia's message", async () => {
    process.env.ENVIA_API_TOKEN = "test";
    answer(400, { meta: "error", error: { message: "Guía ya escaneada" } });
    await expect(cancel()).rejects.toEqual(new EnviaError("Guía ya escaneada"));
    answer(200, { meta: "error", error: { description: "Invalid Option" } });
    await expect(cancel()).rejects.toBeInstanceOf(EnviaError);
  });

  it("a server error or an unreadable answer is not a refusal", async () => {
    process.env.ENVIA_API_TOKEN = "test";
    answer(504, "<html>Gateway Timeout</html>");
    const timeout = await cancel().catch((e: unknown) => e);
    expect(timeout).toBeInstanceOf(Error);
    expect(timeout).not.toBeInstanceOf(EnviaError);
    answer(502, { meta: "error", error: { message: "upstream" } });
    expect(await cancel().catch((e: unknown) => e)).not.toBeInstanceOf(
      EnviaError,
    );
  });

  it("returns the data on success", async () => {
    process.env.ENVIA_API_TOKEN = "test";
    answer(200, { meta: "cancel", data: [{ refundedAmount: 175.42 }] });
    expect(await cancel()).toEqual({ refundedAmount: 175.42 });
  });
});
