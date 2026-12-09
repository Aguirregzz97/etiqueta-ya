import { describe, expect, it } from "vitest";
import {
  scrubBreadcrumb,
  scrubEvent,
  scrubLog,
  scrubText,
  scrubUrl,
} from "./scrub";

describe("scrubUrl", () => {
  it("drops the query and the hash, keeps the path", () => {
    expect(scrubUrl("https://etiquetaya.com/pedido/abc?t=SECRET#x")).toBe(
      "https://etiquetaya.com/pedido/abc",
    );
    expect(scrubUrl("/api/x?token=1")).toBe("/api/x");
    expect(scrubUrl("/carrito")).toBe("/carrito");
  });
});

describe("scrubText", () => {
  it("drops a failed query's values", () => {
    expect(
      scrubText(
        'Failed query: insert into "order" (id, email) values ($1, $2)\nparams: abc,cliente@correo.mx',
      ),
    ).toBe(
      'Failed query: insert into "order" (id, email) values ($1, $2)\nparams: [omitido]',
    );
  });

  it("masks emails and order tokens", () => {
    expect(
      scrubText(
        "sent to Cliente.Uno+x@correo.com.mx from https://etiquetaya.com/pedido/abc?t=SECRET and /pedido/def?t=OTRO&x=1",
      ),
    ).toBe(
      "sent to [correo] from https://etiquetaya.com/pedido/abc and /pedido/def?t=[omitido]&x=1",
    );
  });

  it("leaves ordinary text alone", () => {
    expect(scrubText("orders: shop email failed: timeout")).toBe(
      "orders: shop email failed: timeout",
    );
  });
});

describe("scrubEvent", () => {
  it("removes the order token, the referer, cookies, bodies and the user", () => {
    const event = scrubEvent({
      type: undefined,
      request: {
        url: "https://etiquetaya.com/pedido/abc?t=SECRET",
        query_string: "t=SECRET",
        cookies: { session: "x" },
        headers: {
          "user-agent": "Firefox",
          Referer: "https://etiquetaya.com/pedido/abc?t=SECRET",
        },
        data: { email: "a@b.mx" },
      },
      user: { email: "a@b.mx", ip_address: "1.2.3.4" },
      breadcrumbs: [
        { category: "navigation", data: { from: "/a?t=1", to: "/b?t=2" } },
      ],
    });
    expect(event.request).toEqual({
      url: "https://etiquetaya.com/pedido/abc",
      headers: { "user-agent": "Firefox" },
    });
    expect(event.user).toBeUndefined();
    expect(event.breadcrumbs?.[0].data).toEqual({ from: "/a", to: "/b" });
  });

  it("cleans error titles and messages", () => {
    const event = scrubEvent({
      type: undefined,
      message: "failed for a@b.mx",
      exception: {
        values: [
          { type: "Error", value: "Failed query: select 1\nparams: a@b.mx" },
        ],
      },
    });
    expect(event.message).toBe("failed for [correo]");
    expect(event.exception?.values?.[0].value).toBe(
      "Failed query: select 1\nparams: [omitido]",
    );
  });

  it("cleans traced requests too", () => {
    const event = scrubEvent({
      type: "transaction",
      request: {
        url: "https://etiquetaya.com/pedido/abc?t=SECRET",
        headers: { referer: "https://etiquetaya.com/pedido/abc?t=SECRET" },
      },
      spans: [
        {
          span_id: "1",
          trace_id: "2",
          start_timestamp: 0,
          status: "ok",
          description: "GET /pedido/abc?t=SECRET",
          data: { "url.full": "https://etiquetaya.com/pedido/abc?t=SECRET" },
        },
      ],
    });
    expect(event.request).toEqual({
      url: "https://etiquetaya.com/pedido/abc",
      headers: {},
    });
    expect(event.spans?.[0].description).toBe("GET /pedido/abc?t=[omitido]");
    expect(event.spans?.[0].data?.["url.full"]).toBe(
      "https://etiquetaya.com/pedido/abc",
    );
  });
});

describe("scrubBreadcrumb", () => {
  it("cleans addresses and console messages", () => {
    const crumb = scrubBreadcrumb({
      category: "console",
      message: "checkout: could not start: params: x,a@b.mx",
      data: { url: "/api/design-files/1?x=1", method: "GET" },
    });
    expect(crumb.data).toEqual({ url: "/api/design-files/1", method: "GET" });
    expect(crumb.message).toBe("checkout: could not start: params: [omitido]");
  });
});

describe("console breadcrumbs", () => {
  it("clean the logged arguments, raw errors included", () => {
    const crumb = scrubBreadcrumb({
      category: "console",
      data: {
        arguments: [
          "checkout: could not start:",
          {
            message: "Failed query: insert\nparams: abc,a@b.mx",
            stack: "Error: Failed query: insert\nparams: abc,a@b.mx\n at x",
          },
        ],
        logger: "console",
      },
    });
    expect(JSON.stringify(crumb.data)).not.toContain("a@b.mx");
    expect(crumb.data).toEqual({
      arguments: [
        "checkout: could not start:",
        {
          message: "Failed query: insert\nparams: [omitido]",
          stack: "Error: Failed query: insert\nparams: [omitido]",
        },
      ],
      logger: "console",
    });
  });
});

describe("scrubLog", () => {
  it("cleans the message and string attributes", () => {
    const log = scrubLog({
      level: "error",
      message: "stripe: webhook failed: params: 1,a@b.mx",
      attributes: {
        "message.parameter.0": "sent to a@b.mx",
        "message.parameter.1": 3,
      },
    });
    expect(log.message).toBe("stripe: webhook failed: params: [omitido]");
    expect(log.attributes).toEqual({
      "message.parameter.0": "sent to [correo]",
      "message.parameter.1": 3,
    });
  });
});
