import { describe, expect, it } from "vitest";
import { DEFAULT_ROLE, ROLES, isRole } from "./roles";

describe("roles", () => {
  it("lists customer, staff and owner", () => {
    expect(ROLES).toEqual(["customer", "staff", "owner"]);
  });

  it("defaults new users to customer", () => {
    expect(DEFAULT_ROLE).toBe("customer");
  });

  it("accepts only known roles", () => {
    for (const role of ROLES) expect(isRole(role)).toBe(true);
    for (const value of ["admin", "Owner", "", null, undefined, 1]) {
      expect(isRole(value)).toBe(false);
    }
  });
});
