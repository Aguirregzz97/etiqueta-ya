import { describe, expect, it } from "vitest";
import { designOf, myDesignsFrom, type DesignLineRow } from "./my-designs";

const row = (
  orderId: string,
  day: number,
  kind: string,
  design: object | undefined,
  position = 0,
): DesignLineRow => ({
  orderId,
  orderNumber: 1000 + day,
  placedAt: new Date(`2026-12-${String(day).padStart(2, "0")}T18:00:00Z`),
  kind,
  config: design ? { design } : {},
  position,
});

describe("designOf", () => {
  it("reads a design file reference, not older inline designs", () => {
    expect(
      designOf({ design: { designFileId: "f1", fileName: "logo.pdf" } }),
    ).toEqual({ id: "f1", fileName: "logo.pdf" });
    expect(designOf({ design: { pathname: "designs/old.pdf" } })).toBeNull();
    expect(designOf(null)).toBeNull();
  });
});

describe("myDesignsFrom", () => {
  const designs = myDesignsFrom(
    [
      // One row per design file (its newest line), in no particular order.
      row("a", 5, "digital-label", {
        designFileId: "f1",
        fileName: "logo.pdf",
      }),
      row("b", 8, "laser-label", { designFileId: "f2", fileName: "qr.png" }, 1),
      row("c", 9, "digital-label", { pathname: "designs/old.pdf" }),
      row("c", 9, "catalog", undefined, 1),
    ],
    new Map([
      ["f1", 4],
      ["f2", 1],
    ]),
  );

  it("lists designs newest first, with how many orders used each", () => {
    expect(designs.map((d) => [d.fileName, d.orders])).toEqual([
      ["qr.png", 1],
      ["logo.pdf", 4],
    ]);
  });

  it("keeps the line to order it again from", () => {
    expect(designs[1].latest).toMatchObject({ orderId: "a", position: 0 });
  });
});
