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
  // Scope to menu items; the home catalog and footer repeat these links.
  const items = page.locator('[data-slot="navigation-menu-link"]');
  await expect(
    items.filter({ hasText: /Hojas carta en blanco/ }),
  ).toBeVisible();
  await expect(
    items.filter({ hasText: /DinLabel para diseñar/ }),
  ).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu opens and navigates", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Abrir menú" }).click();
    const menu = page.getByRole("dialog");
    await expect(
      menu.getByRole("button", { name: "Cerrar menú" }),
    ).toBeVisible();
    await menu.getByRole("link", { name: /Hojas láser/ }).click();
    await expect(page).toHaveURL(/\/hojas-laser$/);
    await expect(menu).toBeHidden();
  });
});

test("the laser page previews all six formats", async ({ page }) => {
  await page.goto("/etiquetas-laser");
  await expect(
    page.getByRole("heading", { level: 1, name: /etiquetas láser/i }),
  ).toBeVisible();
  await expect(page.getByTestId("sheet-diagram")).toHaveCount(6);
  // 4 + 6 + 14 + 20 + 80 + 84
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(208);
  await expect(
    page.getByRole("link", { name: /hojas láser en blanco/i }),
  ).toHaveAttribute("href", "/hojas-laser");
});

test("laser sheets: choosing a format updates the drawing and URL", async ({
  page,
}) => {
  await page.goto("/hojas-laser");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(4);
  await page.getByRole("button", { name: "84 por hoja", exact: true }).click();
  await expect(page).toHaveURL(/\/hojas-laser\?formato=84$/);
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(84);
  await expect(page.getByTestId("variant-specs")).toContainText(
    "84 etiquetas de 1 1/4 × 3/4 in",
  );
});

test("laser sheets: the URL picks the format, unknown falls back", async ({
  page,
}) => {
  await page.goto("/hojas-laser?formato=14");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(14);
  await page.goto("/hojas-laser?formato=999");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(4);
});

for (const [path, name] of [
  ["/hojas-laser", "Hojas de etiquetas láser"],
  ["/rollos-termicos", "Rollos de etiquetas térmicas"],
  ["/ribbons", "Ribbons para impresoras térmicas"],
  ["/impresoras", "Impresoras térmicas"],
  ["/software", "DinLabel"],
] as const) {
  test(`${path}: price placeholder and enabled add to cart`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId("product-price")).toHaveText(
      "Precio por confirmar",
    );
    await expect(
      page.getByRole("button", { name: "Agregar al carrito", exact: true }),
    ).toBeEnabled();
  });
}

test("thermal rolls: choosing a size updates the URL", async ({ page }) => {
  await page.goto("/rollos-termicos");
  await page.getByRole("button", { name: "4 × 2 in", exact: true }).click();
  await expect(page).toHaveURL(/\?variante=4x2$/);
  await expect(page.getByTestId("roll-diagram")).toHaveAttribute(
    "aria-label",
    "Rollo de etiquetas de 4 × 2 in",
  );
});

test("laser sheets: same-route navigation without a query resets the format", async ({
  page,
}) => {
  await page.goto("/hojas-laser?formato=84");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(84);
  await page.getByRole("button", { name: "Para imprimir tú mismo" }).click();
  await page.getByRole("link", { name: /Hojas carta en blanco/ }).click();
  await expect(page).toHaveURL(/\/hojas-laser$/);
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(4);
});

const ROUTES = [
  "/etiquetas-digitales",
  "/etiquetas-laser",
  "/hojas-laser",
  "/rollos-termicos",
  "/ribbons",
  "/impresoras",
  "/software",
];

test("home links to every page, and each page has a heading", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const main = page.getByRole("main");
  for (const path of ROUTES) {
    await expect(main.locator(`a[href="${path}"]`).first()).toBeVisible();
  }
  for (const path of ROUTES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  }
});

test("Ver productos scrolls to the catalog", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ver productos" }).click();
  await expect(page).toHaveURL(/#productos$/);
  await expect(page.locator("#productos")).toBeInViewport();
});

test("a desktop menu closes after following a link", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Para imprimir tú mismo" }).click();
  const item = page
    .locator('[data-slot="navigation-menu-link"]')
    .filter({ hasText: "Hojas carta en blanco" });
  await item.click();
  await expect(page).toHaveURL(/\/hojas-laser$/);
  await expect(item).toBeHidden();
});

test("choosing a variant keeps other query params", async ({ page }) => {
  await page.goto("/rollos-termicos?utm_source=fb");
  await page.getByRole("button", { name: "4 × 2 in", exact: true }).click();
  await expect(page).toHaveURL(/\?utm_source=fb&variante=4x2$/);
});
