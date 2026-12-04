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

test("the hero explains the two kinds of label", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Tus etiquetas, con tu diseño",
    }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 2, name: "Etiqueta digital" }),
  ).toBeVisible();
  await expect(
    main.getByText("La más económica", { exact: true }),
  ).toBeVisible();
  await main.getByRole("link", { name: "Crear etiqueta digital" }).click();
  await expect(page).toHaveURL(/\/etiquetas-digitales$/);
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Crear etiqueta láser" })
    .click();
  await expect(page).toHaveURL(/\/etiquetas-laser$/);
});

test("the homepage links to the Tienda", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Ver tienda" })
    .click();
  await expect(page).toHaveURL(/\/tienda$/);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the homepage does not scroll sideways", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("on a tablet", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test("the header fits without sideways scrolling", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(
      page.getByRole("button", { name: "Abrir menú" }),
    ).toBeVisible();
  });
});
