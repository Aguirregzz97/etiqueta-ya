import { expect, test } from "@playwright/test";

test("the Tienda lists every standalone product", async ({ page }) => {
  await page.goto("/tienda");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Imprime tus etiquetas tú mismo",
    }),
  ).toBeVisible();
  const main = page.getByRole("main");
  for (const [href, name] of [
    ["/hojas-laser", "Hojas de etiquetas para tu impresora"],
    ["/rollos-termicos", "Rollos para impresora de etiquetas"],
    ["/ribbons", "Ribbons para impresora de etiquetas"],
    ["/impresoras", "Impresoras de etiquetas"],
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
      name: "Ribbons para impresora de etiquetas",
    }),
  ).toBeVisible();
});

test("the hero asks what the label is for and leads to each kind", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "¿Para qué es tu etiqueta?" }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 2, name: "Etiquetas para productos" }),
  ).toBeVisible();
  await expect(main.getByText("Refri y congelador").first()).toBeVisible();
  await expect(main.getByText("Códigos de barras").first()).toBeVisible();
  await main
    .getByRole("link", { name: "Crear etiqueta para producto" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/etiquetas-para-productos$/);
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Crear etiqueta en hoja" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja$/);
});

test("the difference table and the FAQ answer the basics", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "¿Cuál es la diferencia?" }),
  ).toBeVisible();
  await expect(
    main.getByRole("cell", { name: /Sí, en BOPP con laminado/ }),
  ).toBeVisible();
  const faq = main.getByRole("region", { name: "Preguntas frecuentes" });
  await faq.getByText("¿Cuánto tardan?").click();
  await expect(faq.getByText(/Listas en 3 días hábiles/)).toBeVisible();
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

test("the Tienda filters by printer type", async ({ page }) => {
  await page.goto("/tienda");
  const main = page.getByRole("main");
  const tiles = main.getByRole("list").last().getByRole("listitem");
  await expect(tiles).toHaveCount(5);
  await main
    .getByRole("navigation", { name: "Categorías" })
    .getByRole("link", { name: /Con una impresora de etiquetas/ })
    .click();
  await expect(page).toHaveURL(/\/tienda\?categoria=termica$/);
  await expect(tiles).toHaveCount(4);
  await expect(main.locator('a[href="/hojas-laser"]')).toHaveCount(0);
  await main
    .getByRole("navigation", { name: "Categorías" })
    .getByRole("link", { name: /Con tu impresora de casa/ })
    .click();
  await expect(page).toHaveURL(/\/tienda\?categoria=laser$/);
  await expect(tiles).toHaveCount(2);
  await expect(main.locator('a[href="/software"]')).toHaveCount(1);
  await main.getByRole("link", { name: /^Todo/ }).click();
  await expect(page).toHaveURL(/\/tienda$/);
  await expect(tiles).toHaveCount(5);
});
