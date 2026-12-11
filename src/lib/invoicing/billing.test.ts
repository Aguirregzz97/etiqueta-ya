import { describe, expect, it } from "vitest";
import { normalizeLegalName, validateBilling } from "./billing";
import { paymentFormFor, usesFor } from "./catalogs";

const valid = {
  rfc: " acm010101ab1 ",
  legalName: "Acme Etiquetas, S.A. de C.V.",
  zip: "66220",
  taxSystem: "601",
  cfdiUse: "G03",
  email: "",
};

describe("validateBilling", () => {
  it("cleans the RFC and the name as the SAT has them", () => {
    expect(validateBilling(valid)).toEqual({
      ok: true,
      data: { ...valid, rfc: "ACM010101AB1", legalName: "ACME ETIQUETAS" },
    });
  });

  it("explains each wrong field", () => {
    const r = validateBilling({
      ...valid,
      rfc: "123",
      zip: "6622",
      taxSystem: "999",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["rfc", "taxSystem", "zip"]);
    }
  });

  it("refuses the generic RFC and uses the régimen can't take", () => {
    expect(validateBilling({ ...valid, rfc: "XAXX010101000" }).ok).toBe(false);
    const salaried = validateBilling({
      ...valid,
      rfc: "PEGJ800101AB1",
      taxSystem: "605",
      cfdiUse: "G03",
    });
    expect(salaried.ok ? null : salaried.errors.cfdiUse).toBe(
      "Ese uso no aplica a tu régimen fiscal.",
    );
  });
});

describe("catalogs", () => {
  it("drops the societary suffix in its usual spellings", () => {
    expect(normalizeLegalName("acme  sa de cv")).toBe("ACME");
    expect(normalizeLegalName("Etiquetas del Norte S. de R.L. de C.V.")).toBe(
      "ETIQUETAS DEL NORTE",
    );
    expect(normalizeLegalName("Juan Pérez Garza")).toBe("JUAN PÉREZ GARZA");
  });

  it("gives salaried people only S01", () => {
    expect(usesFor("605")).toEqual(["S01"]);
    expect(usesFor("626")).toContain("G03");
  });

  it("maps Stripe's card funding to the SAT's payment form", () => {
    expect(paymentFormFor("credit")).toBe("04");
    expect(paymentFormFor("debit")).toBe("28");
    expect(paymentFormFor(null)).toBe("04");
  });
});
