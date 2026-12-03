import { expect, test } from "@playwright/test";
import { cleanup, hasDb, seedPaidOrder, signInAs } from "./fixtures/db";

test("the admin panel is not found for guests", async ({ page }) => {
  const list = await page.goto("/admin/pedidos");
  expect(list?.status()).toBe(404);
  const detail = await page.goto(`/admin/pedidos/${crypto.randomUUID()}`);
  expect(detail?.status()).toBe(404);
});

test.describe("with the staging database", () => {
  test.skip(
    !!process.env.CI || !hasDb,
    "Needs DATABASE_URL and BETTER_AUTH_SECRET (local only).",
  );

  const created = { userIds: [] as string[], orderIds: [] as string[] };
  test.afterAll(async () => cleanup(created));

  test("the admin panel is not found for customers", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    const response = await page.goto("/admin/pedidos");
    expect(response?.status()).toBe(404);
  });

  test("staff move an order forward and back, and the customer sees it", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos?q=EY-${seeded.number}`);
    await page
      .getByRole("link", { name: new RegExp(`EY-${seeded.number}`) })
      .click();
    await expect(
      page.getByRole("heading", { name: `EY-${seeded.number}` }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Pasar a En producción" }).click();
    await expect(
      page.getByTestId("stage-stepper").locator('[aria-current="step"]'),
    ).toHaveText(/En producción/);

    const customer = await browser.newContext();
    await customer.addCookies([
      {
        name: "ey_guest",
        value: seeded.guestId,
        domain: "localhost",
        path: "/",
      },
    ]);
    const customerPage = await customer.newPage();
    await customerPage.goto(`/pedido/${seeded.orderId}`);
    await expect(customerPage.getByTestId("order-status")).toHaveText(
      "Tu pedido está en producción.",
    );
    await customer.close();

    await page.getByRole("button", { name: "Deshacer" }).click();
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(
      page.getByTestId("stage-stepper").locator('[aria-current="step"]'),
    ).toHaveText(/Nuevo/);
  });
});
