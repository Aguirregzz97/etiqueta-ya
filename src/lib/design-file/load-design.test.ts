import { describe, expect, it } from "vitest";
import { loadDesign } from "./load-design";

describe("loadDesign", () => {
  it("returns a CDR placeholder without trying to render", async () => {
    const file = new File(["x"], "logo.cdr");
    await expect(loadDesign(file, "cdr", "trim")).resolves.toEqual({
      kind: "placeholder",
      fileName: "logo.cdr",
      format: "cdr",
      reason: "cdr",
    });
  });
});
