import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

// Accessibility (axe, WCAG 2.1 AA + best practices) on the pages customers
// use, in both themes. Reduced motion: the scroll-reveal fades are off, so
// colors are read as a customer sees them once a section is in view.
// Nothing is uploaded (designs are only read in the browser), so it runs
// in CI too.

async function expectNoViolations(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  const found = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help} — ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join(", ")}`,
  );
  expect(found, where).toEqual([]);
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

async function upload(page: Page) {
  await page.getByTestId("file-input").setInputFiles({
    name: "diseno.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toBeVisible();
}

const review = async (page: Page) => {
  await page
    .getByRole("button", { name: "Agregar al carrito" })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByTestId("design-review");
  await expect(dialog).toBeVisible();
  // Dialogs still fade in under reduced motion: read the colors once opaque.
  await expect
    .poll(() => dialog.evaluate((el) => getComputedStyle(el).opacity))
    .toBe("1");
};

for (const theme of ["light", "dark"] as const) {
  test.describe(`accessibility, ${theme} theme`, () => {
    test.use({ colorScheme: theme, reducedMotion: "reduce" });
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    });

    test("home, use pages, Tienda, a product and the cart", async ({
      page,
    }) => {
      for (const path of [
        "/",
        "/etiquetas-para-salsas",
        "/etiquetas-para-regalos",
        "/tienda",
        "/hojas-laser",
        "/carrito",
      ]) {
        await open(page, path);
        await expectNoViolations(page, path);
      }
      await open(page, "/hojas-laser");
      await page.getByRole("button", { name: "Agregar al carrito" }).click();
      await expect(page.getByTestId("cart-count")).toHaveText("1");
      await open(page, "/carrito");
      await expectNoViolations(page, "/carrito with a product");
    });

    test("the digital designer and its review", async ({ page }) => {
      await open(page, "/etiquetas-para-productos");
      await upload(page);
      await expectNoViolations(page, "digital designer");
      await review(page);
      await expectNoViolations(page, "digital review");
    });

    test("the laser designer, ready-made designs and its review", async ({
      page,
    }) => {
      await open(page, "/etiquetas-en-hoja");
      await upload(page);
      await page.getByTestId("ready-designs-toggle").click();
      await expectNoViolations(page, "laser designer");
      await review(page);
      await expectNoViolations(page, "laser review");
    });

    // The phone layout has its own parts: the price card's full-width
    // button, the price pill, and the review's footer pinned while it
    // scrolls.
    test.describe("on a phone", () => {
      test.use({ viewport: { width: 390, height: 844 } });

      for (const path of ["/etiquetas-para-productos", "/etiquetas-en-hoja"]) {
        test(`${path} and its review`, async ({ page }) => {
          await open(page, path);
          await upload(page);
          await expectNoViolations(page, `${path} on a phone`);
          await review(page);
          // Scrolled, so the footer is pinned over the content.
          await page
            .getByTestId("design-review")
            .evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
          await expectNoViolations(page, `${path} review on a phone`);
        });
      }
    });
  });
}
