import { expect, test } from "@playwright/test";
import { cleanup } from "./fixtures/db";
import { noStaging } from "./fixtures/env";
import { makePdf } from "./fixtures/make-pdf";
import { confirmDesignReview } from "./fixtures/review";

// Needs the staging Blob token and Stripe test keys.
test.skip(
  noStaging,
  "Needs Blob and Stripe test keys (local, or the Staging tests workflow).",
);

test("a guest pays in Stripe's form, embedded in the cart, with live shipping", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Tall enough that Stripe's shipping options show without scrolling: a
  // scrolled frame can sit under the site's sticky header, where a click
  // lands on the header instead.
  await page.setViewportSize({ width: 1280, height: 2200 });
  await page.goto("/etiquetas-para-productos");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "pagar.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await expect(
    page.getByTestId("file-card").getByText("pagar.pdf"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await confirmDesignReview(page);
  await expect(
    page.getByText("Agregado al carrito.").filter({ visible: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  await page.getByRole("radio", { name: /Envío a domicilio/ }).check();
  await page.getByRole("button", { name: "Ir a pagar" }).click();
  const step = page.getByTestId("payment-step");
  await expect(step).toBeVisible({ timeout: 30_000 });
  // The pending order this created (cleaned up at the end).
  const orderId = (await step.getAttribute("data-order-id"))!;
  try {
    await expect(page.getByTestId("card-safety")).toContainText(
      "EtiquetaYa nunca los ve ni los guarda",
    );
    // Stripe's form lives in its own frame. No shipping price until the
    // address is quoted (there is no default price).
    const form = page.frameLocator('iframe[src*="elements-inner"]').first();
    await expect(form.locator('input[name="email"]')).toBeVisible({
      timeout: 30_000,
    });
    await expect(form.getByText("Método de envío")).toHaveCount(0);
    await form.locator('input[name="email"]').fill("pago-e2e@example.com");
    await form.locator('input[name="name"]').fill("Cliente E2E");
    await form
      .locator('input[name="addressLine1"]')
      .fill("Av. Insurgentes Sur 200");
    await page.keyboard.press("Escape");
    await form.locator('input[name="postalCode"]').fill("06700");
    await form.locator('input[name="locality"]').fill("Ciudad de México");
    await form
      .locator('select[name="administrativeArea"]')
      .selectOption("CDMX");
    // The address counts as complete with the phone (we ask for it).
    await form.locator('input[name="phone"]').fill("5512345678");
    // A complete address: our server quotes it and replaces the options
    // (live Envia when configured; fixtures/db loads .env.local).
    if (process.env.ENVIA_API_TOKEN) {
      await expect(form.getByText("Envío estándar")).toBeVisible({
        timeout: 30_000,
      });
      // Our summary follows the option selected in Stripe's form.
      const summary = page.getByTestId("payment-summary");
      await expect(page.getByTestId("payment-shipping")).toContainText(
        "Envío estándar",
      );
      await expect(summary).toContainText("Total");
      await expect(summary).not.toContainText("Total sin envío");
      const before = await page.getByTestId("payment-total").textContent();
      const express = form.getByText("Envío express");
      if ((await express.count()) > 0) {
        await express.click();
        await expect(page.getByTestId("payment-shipping")).toContainText(
          "Envío express",
        );
        await expect(page.getByTestId("payment-total")).not.toHaveText(
          before ?? "",
        );
      }
    }
    // Completing the payment itself is Stripe's form (and its bot checks);
    // the paid side is covered by webhook.test.ts and paid-shipping.test.ts.
  } finally {
    await cleanup({ userIds: [], orderIds: [orderId] });
  }
});

test("an order page is not found for anyone else", async ({ page }) => {
  const response = await page.goto(`/pedido/${crypto.randomUUID()}`);
  expect(response?.status()).toBe(404);
  const bad = await page.goto("/pedido/not-a-uuid");
  expect(bad?.status()).toBe(404);
});
