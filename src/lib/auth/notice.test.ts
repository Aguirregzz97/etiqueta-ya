import { describe, expect, it } from "vitest";
import { readAuthNotice, withAuthNotice, withoutAuthNotice } from "./notice";

describe("auth notice param", () => {
  it("adds the notice to a path, keeping its query and hash", () => {
    expect(withAuthNotice("/", "error")).toBe("/?auth=error");
    expect(withAuthNotice("/hojas-laser?formato=6#specs", "error")).toBe(
      "/hojas-laser?formato=6&auth=error#specs",
    );
  });

  it("replaces an existing notice", () => {
    expect(withAuthNotice("/?auth=required", "error")).toBe("/?auth=error");
  });

  it("reads only known notices", () => {
    expect(readAuthNotice("?auth=error")).toBe("error");
    expect(readAuthNotice("?formato=6&auth=required")).toBe("required");
    expect(readAuthNotice("?auth=nope")).toBeNull();
    expect(readAuthNotice("")).toBeNull();
  });

  it("strips the notice and nothing else", () => {
    expect(withoutAuthNotice("/?auth=error")).toBe("/");
    expect(withoutAuthNotice("/hojas-laser?formato=6&auth=error#specs")).toBe(
      "/hojas-laser?formato=6#specs",
    );
  });
});
