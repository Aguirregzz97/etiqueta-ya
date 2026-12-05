import { expect, test } from "@playwright/test";
import { signOrderToken } from "../src/lib/orders/order-token";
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

    const current = page
      .getByTestId("stage-stepper")
      .locator('[aria-current="step"]');
    const advance = page.getByRole("button", { name: "Pasar a producción" });

    // Undo from the toast shown right after a change.
    await advance.click();
    await expect(current).toHaveText(/En producción/);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(current).toHaveText(/Nuevo/);

    await advance.click();
    await expect(current).toHaveText(/En producción/);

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

    // Going back later is in the "more actions" menu.
    await page.getByRole("button", { name: "Más acciones" }).click();
    await page.getByRole("menuitem", { name: "Regresar a Nuevo" }).click();
    await expect(current).toHaveText(/Nuevo/);
  });

  test("staff see the picture of a Tienda product in an order", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "catalog",
        config: { slug: "hojas-laser", variantId: "30" },
        title: "Hojas de etiquetas láser",
      },
    });
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    await expect(
      page.getByTestId("cart-line-image").locator("svg"),
    ).toBeVisible();
  });

  test("an emailed order link opens on any device, a forged one doesn't", async ({
    page,
  }) => {
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);
    const token = signOrderToken(
      seeded.orderId,
      process.env.BETTER_AUTH_SECRET!,
    );

    // No guest cookie and no session: only the signed link opens it.
    await page.goto(`/pedido/${seeded.orderId}?t=${token}`);
    await expect(page.getByTestId("order-status")).toHaveText(
      "Pago recibido. Te avisaremos cuando tu pedido entre a producción.",
    );
    const forged = await page.goto(
      `/pedido/${seeded.orderId}?t=${"x".repeat(token.length)}`,
    );
    expect(forged?.status()).toBe(404);
  });
});
