import { expect, test } from "@playwright/test";
import { signOrderToken } from "../src/lib/orders/order-token";
import { cleanup, hasDb, seedPaidOrder, signInAs } from "./fixtures/db";
import { noStaging } from "./fixtures/env";
import { makePdf } from "./fixtures/make-pdf";
import { confirmDesignReview } from "./fixtures/review";

test.describe("Mis pedidos", () => {
  test.skip(
    noStaging || !hasDb,
    "Needs DATABASE_URL and BETTER_AUTH_SECRET (local, or the Staging tests workflow).",
  );

  const created = { userIds: [] as string[], orderIds: [] as string[] };
  test.afterAll(async () => cleanup(created));

  test("a customer sees their own orders and opens one", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    const mine = await seedPaidOrder({ ownerUserId: userId });
    created.orderIds.push(mine.orderId);

    await page.goto("/cuenta#pedidos");
    const row = page.getByRole("link", {
      name: new RegExp(`^EY-${mine.number}`),
    });
    await expect(row).toContainText("Etiquetas personalizadas");
    await expect(row).toContainText("Nuevo");
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/pedido/${mine.orderId}$`));
    await expect(page.getByTestId("order-status")).toContainText(
      "Pago recibido",
    );

    // Another customer doesn't see it.
    const other = await browser.newContext();
    const { userId: otherId } = await signInAs(other, "customer");
    created.userIds.push(otherId);
    const otherPage = await other.newPage();
    await otherPage.goto("/cuenta");
    await expect(otherPage.getByText("Aún no tienes pedidos.")).toBeVisible();
    await expect(otherPage.getByText(`EY-${mine.number}`)).toHaveCount(0);
    await other.close();
  });

  test("long histories come in pages of 10, newest first", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    const numbers: number[] = [];
    for (let i = 0; i < 11; i++) {
      const o = await seedPaidOrder({
        ownerUserId: userId,
        paidAt: new Date(Date.UTC(2026, 0, 1 + i)),
      });
      created.orderIds.push(o.orderId);
      numbers.push(o.number);
    }
    await page.goto("/cuenta");
    const list = page.getByTestId("orders-list").locator(":scope > li");
    await expect(list).toHaveCount(10);
    await expect(list.first()).toContainText(`EY-${numbers[10]}`);
    const pages = page.getByTestId("orders-pages");
    await expect(pages).toContainText("Página 1 de 2");
    await pages.getByRole("link", { name: "Más antiguos" }).click();
    await expect(page).toHaveURL(/\/cuenta\?pagina=2$/);
    await expect(list).toHaveCount(1);
    await expect(list.first()).toContainText(`EY-${numbers[0]}`);
    // Past the last page: back to the last one.
    await page.goto("/cuenta?pagina=9");
    await expect(page).toHaveURL(/\/cuenta\?pagina=2$/);
    // Billing is its own page in the account menu.
    await page.getByRole("link", { name: "Datos de facturación" }).click();
    await expect(page).toHaveURL(/\/cuenta\/facturacion$/);
    await expect(page.getByTestId("billing-form")).toBeVisible();
  });
});

test.describe("Pedir de nuevo", () => {
  test.skip(
    noStaging || !hasDb,
    "Needs DATABASE_URL, BETTER_AUTH_SECRET and the staging Blob token (local, or the Staging tests workflow).",
  );

  const created = { userIds: [] as string[], orderIds: [] as string[] };
  test.afterAll(async () => cleanup(created));

  test("from the list, a catalog product opens on the same variant", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      ownerUserId: userId,
      line: {
        kind: "catalog",
        config: { slug: "impresoras", variantId: "compacta" },
        title: "Impresoras térmicas",
      },
    });
    created.orderIds.push(seeded.orderId);

    await page.goto("/cuenta");
    await page
      .getByRole("link", { name: `Pedir de nuevo EY-${seeded.number}` })
      .click();
    await expect(page).toHaveURL(/\/impresoras\?.*compacta/);
  });

  test("a custom label reopens in the designer, ready to change and add", async ({
    page,
  }) => {
    // A real uploaded design: add it to the (guest) cart once to get one.
    await page.goto("/etiquetas-para-productos");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("file-input").setInputFiles({
      name: "otra-vez.pdf",
      mimeType: "application/pdf",
      buffer: makePdf(288, 288),
    });
    await expect(
      page.getByTestId("file-card").getByText("otra-vez.pdf"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await confirmDesignReview(page);
    await expect(
      page.getByText("Agregado al carrito.").filter({ visible: true }),
    ).toBeVisible({ timeout: 30_000 });
    const config = await page.evaluate(() => {
      const raw = localStorage.getItem("etiquetaya:cart:v1");
      return JSON.parse(raw!)[0].config as unknown;
    });
    const guestId = (await page.context().cookies()).find(
      (c) => c.name === "ey_guest",
    )!.value;
    const seeded = await seedPaidOrder({
      guestId,
      line: {
        kind: "digital-label",
        config,
        title: "Etiquetas digitales personalizadas",
      },
    });
    created.orderIds.push(seeded.orderId);

    await page.goto(`/pedido/${seeded.orderId}`);
    await page.getByRole("link", { name: "Pedir de nuevo" }).click();
    await expect(
      page.getByText(`Pidiendo de nuevo de tu pedido EY-${seeded.number}`),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByTestId("file-card").getByText("otra-vez.pdf"),
    ).toBeVisible();

    const width = page.getByLabel("Ancho (in)");
    await width.fill("2");
    await width.press("Enter");
    await page
      .getByRole("button", { name: "Agregar al carrito" })
      .filter({ visible: true })
      .click();
    await confirmDesignReview(page);
    // It stays in the designer; the cart now has the changed copy too.
    await expect(
      page.getByText("Agregado al carrito.").filter({ visible: true }),
    ).toBeVisible({ timeout: 30_000 });
    await page.goto("/carrito");
    await expect(page.getByTestId("cart-line")).toHaveCount(2);
    await expect(page.getByTestId("cart-line").nth(1)).toContainText(
      "2 in × 4 in",
    );
  });

  test("is not offered from an email link to someone else", async ({
    page,
  }) => {
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);
    const token = signOrderToken(
      seeded.orderId,
      process.env.BETTER_AUTH_SECRET!,
    );
    await page.goto(`/pedido/${seeded.orderId}?t=${token}`);
    await expect(page.getByTestId("order-status")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Pedir de nuevo" }),
    ).toHaveCount(0);
  });
});
