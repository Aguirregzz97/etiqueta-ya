import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

const cartLink = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Carrito" });

test("a guest adds a product and manages it in the cart", async ({ page }) => {
  await open(page, "/hojas-laser");
  await expect(cartLink(page)).toBeVisible();

  const add = page.getByRole("button", { name: "Agregar al carrito" });
  await add.click();
  await expect(page.getByText("Agregado al carrito.")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await add.click();
  await expect(page.getByTestId("cart-count")).toHaveText("2");

  await page.getByRole("link", { name: "Ver carrito" }).click();
  await expect(page).toHaveURL(/\/carrito$/);
  const line = page.getByTestId("cart-line");
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("Hojas de etiquetas láser");
  await expect(line).not.toContainText("Precio por confirmar");
  await expect(line.getByTestId("line-quantity")).toHaveText("2");

  await line.getByRole("button", { name: "Restar uno" }).click();
  await expect(line.getByTestId("line-quantity")).toHaveText("1");
  await expect(page.getByTestId("cart-count")).toHaveText("1");

  await line.getByRole("button", { name: "Quitar" }).click();
  await expect(page.getByText("Tu carrito está vacío.")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveCount(0);
});

test("different variants are separate lines and survive a reload", async ({
  page,
}) => {
  await open(page, "/hojas-laser");
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  // Pick another format (second variant chip), then add it.
  const chips = page.getByRole("group").first().getByRole("button");
  await chips.nth(1).click();
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("2");

  await open(page, "/carrito");
  await expect(page.getByTestId("cart-line")).toHaveCount(2);
  await page.reload();
  await expect(page.getByTestId("cart-line")).toHaveCount(2);
});

test("an empty cart offers the catalog", async ({ page }) => {
  await open(page, "/carrito");
  await expect(page.getByText("Tu carrito está vacío.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver productos" })).toBeVisible();
});
