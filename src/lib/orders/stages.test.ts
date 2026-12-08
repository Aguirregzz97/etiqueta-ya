import { describe, expect, it } from "vitest";
import {
  emailTracked,
  MAIN_STAGES,
  STAGES,
  STAGE_LABEL,
  nextActionLabel,
  stageLabel,
  canRefund,
  isStage,
  nextStage,
  sendsEmail,
  undoTarget,
} from "./stages";

describe("nextStage", () => {
  it("walks the main stages in order and stops at the end", () => {
    expect(nextStage("new")).toBe("in_production");
    expect(nextStage("in_production")).toBe("ready");
    expect(nextStage("ready")).toBe("delivered");
    expect(nextStage("delivered")).toBeNull();
    expect(nextStage("refunded")).toBeNull();
  });
});

describe("undoTarget", () => {
  it("goes back one main stage", () => {
    expect(undoTarget("new", null)).toBeNull();
    expect(undoTarget("in_production", null)).toBe("new");
    expect(undoTarget("ready", null)).toBe("in_production");
    expect(undoTarget("delivered", null)).toBe("ready");
  });
  it("returns a refunded order to where it was refunded from", () => {
    for (const from of MAIN_STAGES) {
      expect(undoTarget("refunded", from)).toBe(from);
    }
    expect(undoTarget("refunded", null)).toBeNull();
    expect(undoTarget("refunded", "refunded")).toBeNull();
  });
});

describe("canRefund", () => {
  it("allows every stage except refunded", () => {
    for (const s of MAIN_STAGES) expect(canRefund(s)).toBe(true);
    expect(canRefund("refunded")).toBe(false);
  });
});

describe("sendsEmail", () => {
  it("paid, advance and refund events email the customer", () => {
    expect(sendsEmail("paid")).toBe(true);
    expect(sendsEmail("advance")).toBe(true);
    expect(sendsEmail("undo")).toBe(false);
    expect(sendsEmail("refund")).toBe(true);
  });
});

describe("emailTracked", () => {
  it("tracks refund emails only when this code recorded one", () => {
    const at = new Date();
    // Refunds from before refund emails: nothing recorded, no status.
    expect(
      emailTracked({ kind: "refund", emailSentAt: null, emailError: null }),
    ).toBe(false);
    expect(
      emailTracked({ kind: "refund", emailSentAt: at, emailError: null }),
    ).toBe(true);
    expect(
      emailTracked({ kind: "refund", emailSentAt: null, emailError: "x" }),
    ).toBe(true);
    // Stage emails are always tracked; undos never email.
    expect(
      emailTracked({ kind: "advance", emailSentAt: null, emailError: null }),
    ).toBe(true);
    expect(
      emailTracked({ kind: "undo", emailSentAt: null, emailError: null }),
    ).toBe(false);
  });
});

describe("labels", () => {
  it("has a Spanish label for every stage", () => {
    expect(STAGE_LABEL).toEqual({
      new: "Nuevo",
      in_production: "En producción",
      ready: "Listo para recoger",
      delivered: "Entregado",
      refunded: "Reembolsado",
    });
    expect(STAGES.every(isStage)).toBe(true);
    expect(isStage("paid")).toBe(false);
  });
});

describe("labels by delivery type", () => {
  it("names the ready stage by how the order is delivered", () => {
    expect(stageLabel("ready")).toBe("Listo para recoger");
    expect(stageLabel("ready", "pickup")).toBe("Listo para recoger");
    expect(stageLabel("ready", "shipping")).toBe("Enviado");
    expect(stageLabel("in_production", "shipping")).toBe("En producción");
  });
  it("names the next step", () => {
    expect(nextActionLabel("in_production")).toBe("Pasar a producción");
    expect(nextActionLabel("ready", "pickup")).toBe("Marcar como listo");
    expect(nextActionLabel("ready", "shipping")).toBe("Marcar como enviado");
    expect(nextActionLabel("delivered", "shipping")).toBe(
      "Marcar como entregado",
    );
  });
});
