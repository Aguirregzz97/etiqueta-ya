import { expect, test } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

test("the old configurator address redirects", async ({ page }) => {
  const response = await page.goto("/configurador");
  expect(response?.url()).toMatch(/\/etiquetas-para-productos$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Etiquetas para productos" }),
  ).toBeAttached();
});

test("the old label addresses redirect with their query", async ({ page }) => {
  await page.goto("/etiquetas-digitales?editar=abc");
  await expect(page).toHaveURL(/\/etiquetas-para-productos\?editar=abc$/);
  await page.goto("/etiquetas-laser?pedido=x&linea=0");
  await expect(page).toHaveURL(/\/etiquetas-en-hoja\?pedido=x&linea=0$/);
});

test("the desktop navbar has the three links and Crear etiqueta", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(
    nav.getByRole("link", { name: "Etiquetas para productos" }),
  ).toBeVisible();
  await expect(
    nav.getByRole("link", { name: /Etiquetas en hoja carta/ }),
  ).not.toContainText("Pronto");
  await nav.getByRole("link", { name: "Tienda" }).click();
  await expect(page).toHaveURL(/\/tienda$/);

  // "Crear etiqueta" asks which kind: para productos or en hoja carta.
  await page
    .getByRole("banner")
    .getByRole("button", { name: "Crear etiqueta" })
    .click();
  const menu = page.getByTestId("create-label-menu");
  await expect(menu.getByRole("menuitem")).toHaveCount(2);
  await expect(
    menu.getByRole("menuitem", { name: /Etiquetas para productos/ }),
  ).toContainText("frasco o botella");
  await menu.getByRole("menuitem", { name: /Etiquetas en hoja carta/ }).click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja$/);
});

test("Tienda is the current page on a product page", async ({ page }) => {
  await page.goto("/ribbons");
  await expect(
    page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Tienda" }),
  ).toHaveAttribute("aria-current", "page");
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
    // Both kinds of custom label, then the shop.
    await expect(menu.getByText("Crear etiqueta")).toBeVisible();
    await expect(
      menu.getByRole("link", { name: /Etiquetas en hoja carta/ }),
    ).toContainText("impresora de tu casa");
    await expect(menu.getByRole("link", { name: /Tienda/ })).toBeVisible();
    await menu.getByRole("link", { name: /Etiquetas para productos/ }).click();
    await expect(page).toHaveURL(/\/etiquetas-para-productos$/);
    await expect(menu).toBeHidden();
  });
});

test("the laser page opens the designer", async ({ page }) => {
  await page.goto("/etiquetas-en-hoja");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Etiquetas en hoja carta",
    }),
  ).toBeVisible();
});

test("the laser designer offers the selected format's template", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja?formato=30");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("template-link")).toHaveAttribute(
    "href",
    "/api/laser/plantilla/30",
  );
  await expect(page.getByTestId("blank-sheets-link")).toHaveCount(0);
});

test("a ready-made design fills the label and follows the format", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja?formato=50");
  await page.waitForLoadState("networkidle");
  const ready = page.getByTestId("ready-designs");
  // Folded away until asked for.
  const toggle = page.getByTestId("ready-designs-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(
    ready.getByRole("button", { name: /Feliz Navidad/ }),
  ).toHaveCount(0);
  await toggle.click();
  await ready.getByRole("button", { name: /Feliz Navidad/ }).click();
  await expect(page.getByTestId("file-card")).toContainText(
    "Feliz Navidad (EtiquetaYa).pdf",
  );
  // Drawn for the label: it has its shape, so no fit question.
  const format = (id: string) => page.getByTestId(`laser-format-${id}`);
  await expect(format("50")).toHaveAttribute("aria-checked", "true");
  await expect(format("50")).toContainText("✓ Cabe perfecto");
  await expect(page.getByTestId("fit-note")).toHaveCount(0);

  // "Blanco y negro" (the default) shows the design in grays; "A color"
  // brings its colors back.
  const sheetImage = page.getByTestId("laser-sheet").locator("image");
  await expect(sheetImage).toHaveAttribute("data-grayscale", "true");
  await page.getByRole("radio", { name: /A color/ }).click();
  await expect(sheetImage).not.toHaveAttribute("data-grayscale");
  await page.getByRole("radio", { name: /Blanco y negro/ }).click();
  await expect(sheetImage).toHaveAttribute("data-grayscale", "true");

  // Another format it suits: redrawn for that one.
  await format("84").click();
  await expect(format("84")).toContainText("✓ Cabe perfecto");
  await expect(page.getByTestId("fit-note")).toHaveCount(0);

  // Folded again, it says which one is in use.
  await toggle.click();
  await expect(toggle).toContainText("Usando «Feliz Navidad»");
  await toggle.click();

  // A design made for other sizes switches to one of them.
  await ready.getByRole("button", { name: /Frágil/ }).click();
  await expect(page.getByTestId("file-card")).toContainText(
    "Frágil (EtiquetaYa).pdf",
  );
  await expect(format("30")).toHaveAttribute("aria-checked", "true");
  await expect(page).toHaveURL(/formato=30/);

  // The review shows it fitted to the label (nothing is added here).
  await page
    .getByRole("button", { name: "Agregar al carrito" })
    .filter({ visible: true })
    .click();
  await expect(page.getByTestId("design-review")).toContainText(
    "Ajustada a la etiqueta",
  );
});

test("laser sheets: choosing a format updates the drawing and URL", async ({
  page,
}) => {
  await page.goto("/hojas-laser");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(1);
  await page.getByRole("button", { name: "80 por hoja", exact: true }).click();
  await expect(page).toHaveURL(/\/hojas-laser\?formato=80$/);
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(80);
  await expect(page.getByTestId("variant-specs")).toContainText(
    "80 etiquetas de 1¾ × ½″",
  );
});

test("laser sheets: the URL picks the format, unknown falls back", async ({
  page,
}) => {
  await page.goto("/hojas-laser?formato=30");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(30);
  await page.goto("/hojas-laser?formato=999");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(1);
});

for (const [path, name] of [
  ["/rollos-termicos", "Rollos para impresora de etiquetas"],
  ["/ribbons", "Ribbons para impresora de etiquetas"],
  ["/impresoras", "Impresoras de etiquetas"],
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

test("DinLabel is bought on dinlabel.com, not in the cart", async ({
  page,
}) => {
  await page.goto("/software");
  await expect(
    page.getByRole("heading", { level: 1, name: "DinLabel", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("sold-elsewhere")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Comprar en dinlabel\.com/ }),
  ).toHaveAttribute("href", "https://dinlabel.com");
  await expect(page.getByTestId("product-price")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Agregar al carrito" }),
  ).toHaveCount(0);
});

test("laser sheets: sold in packs at a real price", async ({ page }) => {
  await page.goto("/hojas-laser");
  await expect(page.getByTestId("product-price")).toHaveText(
    /^\$[\d,]+\.\d{2}/,
  );
  // The price box (the local-only cost breakdown also names the pack). The
  // pack size is an Ajustes setting, so any size is right here.
  await expect(page.getByTestId("product-price").locator("..")).toContainText(
    /Paquete de [\d,]+ hojas · IVA incluido/,
  );
  await expect(
    page.getByText("Precio según el tipo de cambio del día"),
  ).toBeVisible();
});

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
  await page.goto("/hojas-laser?formato=80");
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(80);
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Hojas de etiquetas para tu impresora" })
    .click();
  await expect(page).toHaveURL(/\/hojas-laser$/);
  await expect(page.getByTestId("sheet-diagram-label")).toHaveCount(1);
});

const ROUTES = [
  "/etiquetas-para-productos",
  "/etiquetas-en-hoja",
  "/tienda",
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

test("choosing a variant keeps other query params", async ({ page }) => {
  await page.goto("/rollos-termicos?utm_source=fb");
  await page.getByRole("button", { name: "4 × 2 in", exact: true }).click();
  await expect(page).toHaveURL(/\?utm_source=fb&variante=4x2$/);
});

test("laser templates download for each format", async ({ request }) => {
  const pdf = await request.get("/api/laser/plantilla/80");
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  const png = await request.get("/api/laser/plantilla/80?tipo=png");
  expect(png.headers()["content-type"]).toContain("image/png");
  const micro = await request.get("/api/laser/plantilla/84");
  expect(micro.headers()["content-type"]).toContain("application/pdf");
  expect((await request.get("/api/laser/plantilla/999")).status()).toBe(404);
});

test("laser quantity: whole-sheet options with prices, kept across formats", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja?formato=30");
  await page.waitForLoadState("networkidle");
  const options = page.getByTestId("laser-quantity-options");
  // No prices before a design.
  await expect(options.getByText(/c\/u/)).toHaveCount(0);
  await expect(
    page.getByTestId("price-needs-design").filter({ visible: true }),
  ).toBeVisible();
  await page.getByTestId("file-input").setInputFiles({
    name: "logo.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(189, 72),
  });
  // The minimum (10 sheets) is chosen first.
  await expect(
    page.getByTestId("laser-sheets-10").getByRole("radio"),
  ).toBeChecked();
  await expect(page.getByTestId("laser-sheets-10")).toContainText(
    "300 etiquetas",
  );
  await expect(options.getByText(/c\/u/)).toHaveCount(4);

  const total = page.getByTestId("price-total").filter({ visible: true });
  const before = await total.innerText();
  await page.getByTestId("laser-sheets-25").click();
  await expect(total).not.toHaveText(before);
  await expect(
    page.getByTestId("laser-sheets-25").getByRole("radio"),
  ).toBeChecked();

  // A sheet choice stays the same number of sheets in another format.
  await page.getByTestId("laser-format-50").click();
  await expect(
    page.getByTestId("laser-sheets-25").getByRole("radio"),
  ).toBeChecked();
  await expect(page.getByTestId("laser-sheets-25")).toContainText(
    "1,250 etiquetas",
  );

  // "Otra cantidad" takes a number of labels.
  await page.getByTestId("laser-sheets-custom").click();
  const input = page.getByLabel("Cantidad de etiquetas");
  await input.fill("2010");
  await input.press("Enter");
  await expect(page.getByTestId("laser-quantity-summary")).toHaveText(
    "Te entregamos 2,050 etiquetas en 41 hojas",
  );

  // A typed count equal to an option (25 sheets of 50) stays typed.
  await input.fill("1250");
  await input.press("Enter");
  await expect(
    page.getByTestId("laser-sheets-custom").getByRole("radio"),
  ).toBeChecked();
  await expect(input).toHaveValue("1,250");
});

test("each label page says what it's for and links to the other", async ({
  page,
}) => {
  await page.goto("/etiquetas-para-productos");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "Etiquetas para productos" }),
  ).toBeVisible();
  await expect(main.getByText("Refri y congelador")).toBeVisible();
  await main
    .getByRole("link", { name: /Mira las etiquetas en hoja carta/ })
    .click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Etiquetas en hoja carta" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Compra hojas en blanco/ }),
  ).toHaveAttribute("href", "/hojas-laser");
});

test("editing a line shows the short intro", async ({ page }) => {
  await page.goto("/etiquetas-para-productos?editar=does-not-exist");
  await expect(
    page.getByRole("heading", { level: 1, name: "Etiquetas para productos" }),
  ).toBeVisible();
  await expect(page.getByText("Refri y congelador")).toHaveCount(0);
});

test("the Tienda explains which printer each product is for", async ({
  page,
}) => {
  await page.goto("/tienda");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Imprime tus etiquetas tú mismo",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Funcionan en impresoras láser y de tinta.").first(),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Con una impresora de etiquetas/ })
    .first()
    .click();
  await expect(page).toHaveURL(/categoria=termica/);
  await page.goto("/hojas-laser");
  await expect(
    page.getByText("Para impresoras láser y de tinta"),
  ).toBeVisible();
});

test("search engines: robots, sitemap, noindex and titles", async ({
  page,
  request,
}) => {
  // Outside production nothing is indexed.
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/etiquetas-para-productos");
  expect(sitemap).toContain("/hojas-laser");
  await page.goto("/carrito");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  await page.goto("/etiquetas-en-hoja");
  await expect(page).toHaveTitle("Etiquetas en hoja carta · EtiquetaYa");
  await page.goto("/");
  await expect(page).toHaveTitle(
    "EtiquetaYa · Etiquetas personalizadas en Monterrey",
  );
});

test("pages share a generated image", async ({ page, request }) => {
  for (const path of ["/", "/etiquetas-para-productos", "/hojas-laser"]) {
    await page.goto(path);
    const og = await page
      .locator('meta[property="og:image"]')
      .getAttribute("content");
    expect(og).toContain("opengraph-image");
    const url = new URL(og!);
    const res = await request.get(url.pathname + url.search);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
});
