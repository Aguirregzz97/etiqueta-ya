import { expect, type Page } from "@playwright/test";

/**
 * After "Agregar al carrito" / "Actualizar carrito" in a designer: confirm
 * "Revisa tu diseño".
 */
export async function confirmDesignReview(page: Page) {
  const dialog = page.getByTestId("design-review");
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("design-review-confirm").click();
  await expect(dialog).toHaveCount(0);
}
