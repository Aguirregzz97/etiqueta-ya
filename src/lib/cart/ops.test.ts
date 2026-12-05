import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/lib/catalog/products";
import {
  addLine,
  cartCount,
  cartTotals,
  clampQuantity,
  diffLines,
  mergeLines,
  removeLine,
  canReplaceLine,
  replaceLine,
  setLineQuantity,
  type LineMaker,
} from "./ops";
import type { CartItem, NewCartItem } from "./types";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

function maker(): LineMaker {
  let n = 0;
  return { id: () => `new${++n}`, now: () => "2026-12-02T00:00:00.000Z" };
}

const variants = PRODUCTS[0].variants;
const sheet = (variant = 0, quantity = 1): NewCartItem => ({
  kind: "catalog",
  config: {
    slug: "hojas-laser",
    variantId: variants[variant].id,
    packSheets: 100,
  },
  quantity,
});
const roll = (): NewCartItem => ({
  kind: "catalog",
  config: { slug: "rollos-termicos", variantId: "4x6" },
  quantity: 1,
});
const label = (): NewCartItem => ({
  kind: "digital-label",
  config: {
    material: "satin-gloss",
    laminate: "none",
    shape: "rounded",
    widthIn: 3,
    heightIn: 2,
    marginIn: 0,
    unit: "in",
    labels: 1008,
    design: {
      pathname: "designs/a.pdf",
      fileName: "a.pdf",
      format: "pdf",
      sizeBytes: 10,
    },
  },
  quantity: 1,
});
const line = (id: string, input: NewCartItem): CartItem => ({
  ...input,
  id,
  addedAt: "2026-12-01T00:00:00.000Z",
});

describe("clampQuantity", () => {
  it("rounds and keeps 1–999", () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(2.6)).toBe(3);
    expect(clampQuantity(5000)).toBe(999);
    expect(clampQuantity(Number.NaN)).toBe(1);
  });
});

describe("addLine", () => {
  it("appends a new line", () => {
    const r = addLine([], sheet(), maker());
    expect(r).toEqual({
      ok: true,
      lineId: "new1",
      items: [line("new1", sheet())].map((i) => ({
        ...i,
        addedAt: "2026-12-02T00:00:00.000Z",
      })),
    });
  });

  it("adds to the quantity of the same catalog variant, capped at 999", () => {
    const items = [line("a", sheet(0, 998))];
    const r = addLine(items, sheet(0, 5), maker());
    expect(r.ok && r.items).toEqual([{ ...items[0], quantity: 999 }]);
    expect(r.ok && r.lineId).toBe("a");
  });

  it("keeps different variants and every label on separate lines", () => {
    let items: CartItem[] = [];
    const make = maker();
    for (const input of [sheet(0), sheet(1), label(), label()]) {
      const r = addLine(items, input, make);
      if (!r.ok) throw new Error("unexpected");
      items = r.items;
    }
    expect(items).toHaveLength(4);
  });

  it("refuses a 51st line", () => {
    const items = Array.from({ length: 50 }, (_, i) => line(`l${i}`, label()));
    expect(addLine(items, label(), maker())).toEqual({
      ok: false,
      error: "full",
    });
    // Raising an existing line still works when full.
    const full = [...items.slice(1), line("s", sheet())];
    expect(addLine(full, sheet(), maker()).ok).toBe(true);
  });
});

describe("setLineQuantity / removeLine", () => {
  const items = [line("a", sheet()), line("b", label())];
  it("sets a clamped quantity on one line", () => {
    expect(setLineQuantity(items, "a", 1200).map((i) => i.quantity)).toEqual([
      999, 1,
    ]);
    expect(setLineQuantity(items, "missing", 3)).toEqual(items);
  });
  it("removes one line", () => {
    expect(removeLine(items, "a").map((i) => i.id)).toEqual(["b"]);
  });
});

describe("mergeLines", () => {
  it("adds guest lines into the account cart with the same-line rule", () => {
    const base = [line("acc", sheet(0, 2))];
    const incoming = [line("g1", sheet(0, 3)), line("g2", label())];
    const r = mergeLines(base, incoming, maker());
    expect(r.dropped).toBe(0);
    expect(r.items.map((i) => [i.id, i.quantity])).toEqual([
      ["acc", 5],
      ["new1", 1],
    ]);
  });

  it("drops what doesn't fit in 50 lines", () => {
    const base = Array.from({ length: 49 }, (_, i) => line(`b${i}`, label()));
    const r = mergeLines(
      base,
      [line("g1", label()), line("g2", label())],
      maker(),
    );
    expect(r.items).toHaveLength(50);
    expect(r.dropped).toBe(1);
  });
});

describe("diffLines", () => {
  it("lists inserts, quantity updates and deletes", () => {
    const before = [line("a", sheet()), line("b", label())];
    const after = [{ ...before[0], quantity: 4 }, line("c", sheet(1))];
    expect(diffLines(before, after)).toEqual({
      inserts: [after[1]],
      updates: [
        { id: "a", quantity: 4, kind: "catalog", config: before[0].config },
      ],
      deletes: ["b"],
    });
  });
  it("reports config changes as updates", () => {
    const before = [line("a", label())];
    const after = [
      { ...before[0], config: { ...(before[0].config as object), widthIn: 4 } },
    ];
    expect(diffLines(before, after).updates).toEqual([
      { id: "a", quantity: 1, kind: "digital-label", config: after[0].config },
    ]);
  });
});

describe("cartCount / cartTotals", () => {
  it("counts quantities", () => {
    expect(cartCount([line("a", sheet(0, 2)), line("b", label())])).toBe(3);
  });

  it("totals priced lines and counts unpriced ones", () => {
    const items = [line("a", roll()), line("b", label())];
    const totals = cartTotals(items, {
      mxnPerUsd: 20,
      settings: DEFAULT_SETTINGS,
    });
    expect(totals.lines[0].unitPrice).toBeNull(); // rolls have no price yet
    expect(totals.lines[0].lineTotal).toBeNull();
    expect(totals.unpricedCount).toBe(1);
    expect(totals.unavailableCount).toBe(0);
    expect(totals.lines[1].lineTotal).toBe(totals.lines[1].unitPrice);
    expect(totals.subtotal).toBe(totals.lines[1].lineTotal);
    expect(totals.lines[1].description.title).toBe(
      "Etiquetas digitales personalizadas",
    );
  });

  it("splits the total into products, job charges and IVA", () => {
    const totals = cartTotals(
      [line("a", sheet(0, 2)), line("b", label()), line("c", roll())],
      { mxnPerUsd: 20, settings: DEFAULT_SETTINGS },
    );
    const { breakdown } = totals;
    expect(breakdown.total).toBe(totals.subtotal);
    expect(breakdown.fixed).toBe(150); // one custom label job
    const cents = (n: number) => Math.round(n * 100);
    expect(
      cents(breakdown.items) + cents(breakdown.fixed) + cents(breakdown.iva),
    ).toBe(cents(breakdown.total));
  });

  it("counts removed products apart from lines waiting for a price", () => {
    const gone = line("c", {
      kind: "catalog",
      config: { slug: "hojas-laser", variantId: "84" },
      quantity: 1,
    });
    const totals = cartTotals([line("a", roll()), gone], {
      mxnPerUsd: 20,
      settings: DEFAULT_SETTINGS,
    });
    expect(totals.unpricedCount).toBe(1);
    expect(totals.unavailableCount).toBe(1);
  });
});

describe("canReplaceLine", () => {
  it("needs a known id and the same kind", () => {
    const items = [line("a", sheet()), line("b", label())];
    expect(canReplaceLine(items, "a", sheet(1))).toBe(true);
    expect(canReplaceLine(items, "a", label())).toBe(false);
    expect(canReplaceLine(items, "zz", sheet())).toBe(false);
  });
});

describe("replaceLine", () => {
  it("keeps id, position, addedAt and quantity; swaps kind and config", () => {
    const items = [line("a", sheet()), line("b", label()), line("c", sheet(1))];
    items[1] = { ...items[1], quantity: 3 };
    const next = replaceLine(items, "b", {
      ...label(),
      config: { ...(label().config as object), widthIn: 4 },
    });
    expect(next.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(next[1].quantity).toBe(3);
    expect(next[1].addedAt).toBe(items[1].addedAt);
    expect((next[1].config as { widthIn: number }).widthIn).toBe(4);
  });
  it("leaves the list alone when the id is unknown", () => {
    const items = [line("a", sheet())];
    expect(replaceLine(items, "zz", label())).toEqual(items);
  });
});

describe("custom label jobs", () => {
  it("stay at one per line, so the job charge is paid once", () => {
    const added = addLine([], { ...label(), quantity: 3 }, maker());
    if (!added.ok) throw new Error("not added");
    expect(added.items[0].quantity).toBe(1);
    const raised = setLineQuantity(added.items, added.lineId, 5);
    expect(raised[0].quantity).toBe(1);
    // Catalog lines still go up to the usual maximum.
    const sheets = addLine([], sheet(0, 3), maker());
    if (!sheets.ok) throw new Error("not added");
    expect(setLineQuantity(sheets.items, sheets.lineId, 5)[0].quantity).toBe(5);
  });
});
