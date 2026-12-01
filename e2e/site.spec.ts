import { expect, test } from "@playwright/test";

test("the old configurator address redirects", async ({ page }) => {
  const response = await page.goto("/configurador");
  expect(response?.url()).toMatch(/\/etiquetas-digitales$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /etiquetas digitales/i }),
  ).toBeAttached();
});

test("the desktop menu lists both groups", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Para imprimir tú mismo" }).click();
  // Match the menu items by their descriptions; the footer has plain links.
  await expect(
    page.getByRole("link", { name: /Hojas carta en blanco/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /DinLabel para diseñar/ }),
  ).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu opens and navigates", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Abrir menú" }).click();
    const menu = page.getByRole("dialog");
    await menu.getByRole("link", { name: /Digitales/ }).click();
    await expect(page).toHaveURL(/\/etiquetas-digitales$/);
    await expect(menu).toBeHidden();
  });
});
