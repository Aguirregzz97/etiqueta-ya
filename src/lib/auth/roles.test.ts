import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROLE,
  ROLES,
  ROLE_LABEL,
  isRole,
  roleChangeRefusal,
  roleLabel,
} from "./roles";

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

  it("labels every role in Spanish, and an unknown one as stored", () => {
    expect(ROLES.map((r) => ROLE_LABEL[r])).toEqual([
      "Cliente",
      "Personal",
      "Dueño",
    ]);
    expect(roleLabel("staff")).toBe("Personal");
    expect(roleLabel("admin")).toBe("admin");
  });

  it("lets an owner change someone else's role, even an unknown one", () => {
    expect(roleChangeRefusal("a", "b", "customer", "staff")).toBeNull();
    expect(roleChangeRefusal("a", "b", "owner", "customer")).toBeNull();
    expect(roleChangeRefusal("a", "b", "admin", "staff")).toBeNull();
  });

  it("refuses an owner's own role, so one owner always remains", () => {
    expect(roleChangeRefusal("a", "a", "owner", "staff")).toBe("self");
  });

  it("refuses a change to the same role", () => {
    expect(roleChangeRefusal("a", "b", "staff", "staff")).toBe("same");
  });
});
