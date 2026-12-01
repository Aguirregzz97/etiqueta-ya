import { expect, test, type Page } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

// 1x1 red PNG.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const png = () => ({
  name: "logo.png",
  mimeType: "image/png",
  buffer: Buffer.from(PNG_BASE64, "base64"),
});

// Wait for hydration so the file input's onChange handler is attached.
async function openConfigurator(page: Page) {
  await page.goto("/configurador");
  await page.waitForLoadState("networkidle");
}

const upload = (
  page: Page,
  file: Parameters<ReturnType<Page["getByTestId"]>["setInputFiles"]>[0],
) => page.getByTestId("file-input").setInputFiles(file);

test("configure a label from upload to demo checkout", async ({ page }) => {
  await openConfigurator(page);
  await expect(page.getByTestId("preview-stage")).toBeVisible();

  // 4 × 6 in page (72 pt per inch).
  await upload(page, {
    name: "diseno.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 432),
  });
  await expect(page.getByText("diseno.pdf")).toBeVisible();
  await expect(page.getByLabel("Ancho (in)")).toHaveValue("4");
  await expect(page.getByLabel("Alto (in)")).toHaveValue("6");

  const total = page.getByTestId("price-total");
  let previous = await total.textContent();
  for (const option of ["BOPP blanco", "Laminado mate", "Círculo", "5,000"]) {
    await page.getByRole("button", { name: option, exact: true }).click();
    await expect(total).not.toHaveText(previous ?? "");
    previous = await total.textContent();
  }

  await page.getByRole("button", { name: "Pagar" }).click();
  await expect(page.getByText("Pedido de demostración")).toBeVisible();
});

test("default state quotes whole sheets in pesos", async ({ page }) => {
  await openConfigurator(page);
  await expect(page.getByTestId("quantity-summary")).toHaveText(
    "Recibes 1,008 etiquetas en 48 planillas (21 por planilla).",
  );
  // The rate depends on Banxico (dev) or the fallback (CI), so check the shape only.
  await expect(page.getByTestId("price-total")).toHaveText(
    /^\$\d{1,3}(,\d{3})*\.\d{2}$/,
  );
});

test("small orders are charged the 40-sheet minimum", async ({ page }) => {
  await openConfigurator(page);
  const input = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await input.fill("100");
  await input.press("Enter");
  await expect(page.getByTestId("quantity-summary")).toContainText(
    "Pedido mínimo: 40 planillas (840 etiquetas).",
  );
});

test("the sheet view nests every label on the tabloid", async ({ page }) => {
  await openConfigurator(page);
  await page.getByRole("button", { name: "Planilla", exact: true }).click();
  await expect(page.getByTestId("sheet-badge")).toHaveText(
    /^21 por planilla · \d+% aprovechado$/,
  );
  await expect(page.getByTestId("sheet-label")).toHaveCount(21);
});

test("multi-page PDF shows the page-count notice", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "multi.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 432, 3),
  });
  await expect(page.getByText("multi.pdf")).toBeVisible();
  await expect(
    page.getByText("Tu PDF tiene varias páginas; usamos la primera."),
  ).toBeVisible();
});

test("PNG upload renders in the preview", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, png());
  await expect(page.getByText("logo.png")).toBeVisible();
  await expect(
    page.getByTestId("preview-stage").locator('image[href^="blob:"]'),
  ).toHaveCount(1);
});

test("non-PDF-compatible .ai shows the fallback message", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "arte.ai",
    mimeType: "application/postscript",
    buffer: Buffer.from(Array.from({ length: 256 }, (_, i) => (i * 37) % 256)),
  });
  await expect(
    page.getByText("Archivo: arte.ai", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No pudimos mostrar tu archivo AI.", { exact: false }),
  ).toBeVisible();
});

test("replacing an upload revokes the previous object URL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const revoked: string[] = [];
    (window as unknown as { __revoked: string[] }).__revoked = revoked;
    const original = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
      original(url);
    };
  });
  await openConfigurator(page);
  await upload(page, png());
  const image = page
    .getByTestId("preview-stage")
    .locator('image[href^="blob:"]');
  await expect(image).toHaveCount(1);
  const firstUrl = await image.getAttribute("href");

  await upload(page, { ...png(), name: "second.png" });
  await expect(page.getByText("second.png")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        (url) =>
          (window as unknown as { __revoked: string[] }).__revoked.includes(
            url!,
          ),
        firstUrl,
      ),
    )
    .toBe(true);
});
