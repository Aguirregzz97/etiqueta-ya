// Invoicing against Facturapi's test mode and the staging DB (local, or the
// Staging tests workflow):
// datos de facturación in /cuenta/facturacion from a constancia, a customer asking for
// an order's invoice, the invoice stamped on delivery, and cancelling it.
import { expect, test } from "@playwright/test";
import { noStaging } from "./fixtures/env";
import {
  cleanup,
  hasDb,
  seedPaidOrder,
  setStage,
  signInAs,
} from "./fixtures/db";
import { makeConstancia } from "./fixtures/make-constancia";

test.describe("invoicing (Facturapi test mode)", () => {
  test.skip(
    noStaging ||
      !hasDb ||
      !(process.env.FACTURAPI_KEY ?? "").startsWith("sk_test_"),
    "Needs the staging DB and a Facturapi test key (local, or the Staging tests workflow).",
  );

  const created = {
    userIds: [] as string[],
    orderIds: [] as string[],
    designFileIds: [] as string[],
  };
  test.afterAll(async () => cleanup(created));

  test("customers fill their billing data from their constancia", async ({
    context,
    page,
  }) => {
    test.setTimeout(90_000);
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    await page.goto("/cuenta/facturacion");
    const form = page.getByTestId("billing-form");
    await form.getByTestId("constancia-input").setInputFiles({
      name: "constancia.pdf",
      mimeType: "application/pdf",
      buffer: await makeConstancia(),
    });
    await expect(form.getByTestId("billing-rfc")).toHaveValue("PEGJ800101AB1");
    await expect(form.getByTestId("billing-name")).toHaveValue(
      "JUAN CARLOS PÉREZ GARZA",
    );
    await expect(form.getByTestId("billing-zip")).toHaveValue("64000");
    // Two régimenes in the constancia: only those are offered.
    await form.getByTestId("billing-tax-system").click();
    await expect(page.getByRole("option")).toHaveCount(2);
    await page.getByRole("option", { name: /626/ }).click();
    await expect(form.getByTestId("billing-use")).toContainText("G03");
    // The SAT checks the data on save: a made-up RFC is refused.
    await form.getByTestId("billing-save").click();
    await expect(form.getByRole("alert")).toContainText("SAT", {
      timeout: 30_000,
    });
    // The SAT's test taxpayer passes.
    await form.getByTestId("billing-rfc").fill("EKU9003173C9");
    await form.getByTestId("billing-name").fill("Escuela Kemper Urgate");
    await form.getByTestId("billing-zip").fill("42501");
    await form.getByTestId("billing-tax-system").click();
    await page.getByRole("option", { name: /^601/ }).click();
    await form.getByTestId("billing-save").click();
    const saved = page.getByTestId("billing-saved");
    await expect(saved).toContainText("EKU9003173C9", { timeout: 30_000 });
    await expect(saved).toContainText("601");
  });

  test("a guest asks for an invoice; it's stamped on delivery and can be canceled", async ({
    browser,
    context,
    page,
  }) => {
    test.setTimeout(120_000);
    const seeded = await seedPaidOrder({
      line: {
        kind: "catalog",
        config: { slug: "hojas-laser", variantId: "30" },
        title: "Hojas láser",
      },
    });
    created.orderIds.push(seeded.orderId);

    // The customer, from the browser that placed it.
    const customer = await browser.newContext();
    await customer.addCookies([
      {
        name: "ey_guest",
        value: seeded.guestId,
        domain: "localhost",
        path: "/",
      },
    ]);
    const own = await customer.newPage();
    await own.goto(`/pedido/${seeded.orderId}`);
    const box = own.getByTestId("order-invoice");
    await box.getByTestId("invoice-ask").click();
    const form = box.getByTestId("billing-form");
    await form.getByTestId("billing-rfc").fill("EKU9003173C9");
    await form.getByTestId("billing-name").fill("Escuela Kemper Urgate");
    await form.getByTestId("billing-zip").fill("42501");
    await form.getByTestId("billing-tax-system").click();
    await own.getByRole("option", { name: /^601/ }).click();
    await form.getByTestId("billing-save").click();
    await expect(box).toContainText("cuando entreguemos", { timeout: 30_000 });
    await expect(box.getByTestId("invoice-waiting")).toContainText(
      "ESCUELA KEMPER URGATE (EKU9003173C9)",
    );

    // Staff deliver it: the invoice is stamped right after.
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    await setStage(seeded.orderId, "ready");
    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    await page.getByRole("button", { name: "Marcar como entregado" }).click();
    const card = page.getByTestId("invoice-card");
    await expect(async () => {
      await page.reload();
      await expect(card.getByTestId("invoice-live")).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 60_000 });
    await expect(card).toContainText("ESCUELA KEMPER URGATE");

    // The customer downloads it from the order page.
    await own.reload();
    const pdf = await own.request.get(
      (await box.getByTestId("invoice-pdf").getAttribute("href"))!,
    );
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await customer.close();

    // Anyone else gets nothing.
    const stranger = await browser.newContext();
    const href = await card
      .getByRole("link", { name: "XML" })
      .getAttribute("href");
    expect(
      (await stranger.request.get(`http://localhost:3000${href}`)).status(),
    ).toBe(404);
    await stranger.close();

    // Staff cancel it (small and fresh: no acceptance needed).
    await card.getByRole("button", { name: "Cancelar factura" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancelar factura" })
      .click();
    await expect(card).toContainText("Cancelada", { timeout: 30_000 });
    await expect(card.getByTestId("invoice-issue")).toBeVisible();
  });
});
