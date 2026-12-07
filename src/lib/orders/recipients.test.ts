import { describe, expect, it } from "vitest";
import { deliverableRecipients } from "./recipients";

describe("deliverableRecipients", () => {
  it("drops addresses on domains reserved for tests (RFC 2606)", () => {
    expect(
      deliverableRecipients([
        "e2e@example.com",
        "a@shop.example",
        "b@mail.test",
        "c@x.invalid",
        "Ana <ana@EXAMPLE.COM>",
      ]),
    ).toEqual([]);
  });
  it("keeps real addresses", () => {
    expect(deliverableRecipients(["ana@gmail.com", "x@example.com"])).toEqual([
      "ana@gmail.com",
    ]);
    expect(deliverableRecipients("pedidos@etiquetaya.com")).toEqual([
      "pedidos@etiquetaya.com",
    ]);
  });
});
