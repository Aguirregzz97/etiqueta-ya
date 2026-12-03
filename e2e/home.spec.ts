import { expect, test } from "@playwright/test";

test("the Tienda lists every standalone product", async ({ page }) => {
  await page.goto("/tienda");
  await expect(
    page.getByRole("heading", { level: 1, name: "Tienda" }),
  ).toBeVisible();
  const main = page.getByRole("main");
  for (const [href, name] of [
    ["/hojas-laser", "Hojas de etiquetas láser"],
    ["/rollos-termicos", "Rollos de etiquetas térmicas"],
    ["/ribbons", "Ribbons para impresoras térmicas"],
    ["/impresoras", "Impresoras térmicas"],
    ["/software", "DinLabel"],
  ] as const) {
    const card = main.locator(`a[href="${href}"]`);
    await expect(card).toContainText(name);
  }
  await main.locator('a[href="/ribbons"]').click();
  await expect(page).toHaveURL(/\/ribbons$/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Ribbons para impresoras térmicas",
    }),
  ).toBeVisible();
});
