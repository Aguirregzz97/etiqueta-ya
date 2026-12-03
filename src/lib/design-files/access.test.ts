import { describe, expect, it } from "vitest";
import {
  canUseDesignFile,
  designFilePathname,
  isGuestId,
  isStaffRole,
} from "./access";

const userRow = { ownerUserId: "u1", ownerGuestId: null };
const guestRow = {
  ownerUserId: null,
  ownerGuestId: "6f1c1b2e-6a0d-4d7e-9a43-0b8f0c3f8a11",
};

describe("canUseDesignFile", () => {
  it("lets the owning user in", () => {
    expect(canUseDesignFile(userRow, { userId: "u1", guestId: null })).toBe(
      true,
    );
    expect(
      canUseDesignFile(userRow, {
        userId: "u1",
        guestId: guestRow.ownerGuestId,
      }),
    ).toBe(true);
  });
  it("keeps other users and guests out of a user's file", () => {
    expect(canUseDesignFile(userRow, { userId: "u2", guestId: null })).toBe(
      false,
    );
    expect(
      canUseDesignFile(userRow, {
        userId: null,
        guestId: guestRow.ownerGuestId,
      }),
    ).toBe(false);
  });
  it("lets the owning guest browser in, even after sign-in", () => {
    expect(
      canUseDesignFile(guestRow, {
        userId: null,
        guestId: guestRow.ownerGuestId,
      }),
    ).toBe(true);
    expect(
      canUseDesignFile(guestRow, {
        userId: "u1",
        guestId: guestRow.ownerGuestId,
      }),
    ).toBe(true);
  });
  it("keeps other guests and anonymous requests out", () => {
    expect(
      canUseDesignFile(guestRow, {
        userId: null,
        guestId: "00000000-0000-4000-8000-000000000000",
      }),
    ).toBe(false);
    expect(canUseDesignFile(guestRow, { userId: null, guestId: null })).toBe(
      false,
    );
    expect(
      canUseDesignFile(
        { ownerUserId: null, ownerGuestId: null },
        { userId: null, guestId: null },
      ),
    ).toBe(false);
  });
});

describe("designFilePathname / isGuestId", () => {
  it("builds designs/<id>.<ext>", () => {
    expect(designFilePathname("abc", "pdf")).toBe("designs/abc.pdf");
  });
  it("accepts only UUIDs as guest ids", () => {
    expect(isGuestId(guestRow.ownerGuestId)).toBe(true);
    expect(isGuestId("nope")).toBe(false);
    expect(isGuestId(undefined)).toBe(false);
  });
});

describe("isStaffRole", () => {
  it("is true for staff and owner only", () => {
    expect(isStaffRole("staff")).toBe(true);
    expect(isStaffRole("owner")).toBe(true);
    for (const role of ["customer", "admin", null, undefined, ""]) {
      expect(isStaffRole(role)).toBe(false);
    }
  });
});
