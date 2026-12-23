import { expect, test } from "@playwright/test";
import { signOrderToken } from "../src/lib/orders/order-token";
import { noStaging } from "./fixtures/env";
import { makePdf } from "./fixtures/make-pdf";
import {
  attachDesignFile,
  cleanup,
  hasDb,
  seedPaidOrder,
  signInAs,
  seedShipment,
  setStage,
} from "./fixtures/db";

test("the admin panel is not found for guests", async ({ page }) => {
  const list = await page.goto("/admin/pedidos");
  expect(list?.status()).toBe(404);
  const detail = await page.goto(`/admin/pedidos/${crypto.randomUUID()}`);
  expect(detail?.status()).toBe(404);
});

test.describe("with the staging database", () => {
  test.skip(
    noStaging || !hasDb,
    "Needs DATABASE_URL and BETTER_AUTH_SECRET (local, or the Staging tests workflow).",
  );

  const created = {
    userIds: [] as string[],
    orderIds: [] as string[],
    designFileIds: [] as string[],
  };
  test.afterAll(async () => cleanup(created));

  test("the admin panel is not found for customers", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "customer");
    created.userIds.push(userId);
    const response = await page.goto("/admin/pedidos");
    expect(response?.status()).toBe(404);
  });

  test("staff move an order forward and back, and the customer sees it", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos?q=EY-${seeded.number}`);
    await page
      .getByRole("link", { name: new RegExp(`EY-${seeded.number}`) })
      .click();
    await expect(
      page.getByRole("heading", { name: `EY-${seeded.number}` }),
    ).toBeVisible();

    const current = page
      .getByTestId("stage-stepper")
      .locator('[aria-current="step"]');
    const advance = page.getByRole("button", { name: "Pasar a producción" });

    // Undo from the toast shown right after a change.
    await advance.click();
    await expect(current).toHaveText(/En producción/);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(current).toHaveText(/Nuevo/);

    await advance.click();
    await expect(current).toHaveText(/En producción/);

    const customer = await browser.newContext();
    await customer.addCookies([
      {
        name: "ey_guest",
        value: seeded.guestId,
        domain: "localhost",
        path: "/",
      },
    ]);
    const customerPage = await customer.newPage();
    await customerPage.goto(`/pedido/${seeded.orderId}`);
    await expect(customerPage.getByTestId("order-status")).toHaveText(
      "Tu pedido está en producción.",
    );
    await customer.close();

    // Going back later is in the "more actions" menu.
    await page.getByRole("button", { name: "Más acciones" }).click();
    await page.getByRole("menuitem", { name: "Regresar a Nuevo" }).click();
    await expect(current).toHaveText(/Nuevo/);
  });

  test("the board moves an order to the next column, and undo brings it back", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    // Paid long ago, so it is near the top of its column whatever else
    // staging holds (columns show the oldest 100).
    const seeded = await seedPaidOrder({
      paidAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
    });
    created.orderIds.push(seeded.orderId);

    await page.goto("/admin/pedidos");
    const nuevos = page.getByTestId("board-column-new");
    const produccion = page.getByTestId("board-column-in_production");
    const card = (column: typeof nuevos) =>
      column.getByTestId(`board-card-${seeded.number}`);

    await expect(card(nuevos)).toBeVisible();
    await card(nuevos)
      .getByRole("button", { name: "Pasar a producción" })
      .click();
    await expect(card(produccion)).toBeVisible();
    await expect(card(nuevos)).toHaveCount(0);

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(card(nuevos)).toBeVisible();
    await expect(card(produccion)).toHaveCount(0);
    // Undoing keeps its age in the stage (a year), not "ahora".
    await expect(card(nuevos)).toContainText("hace 365 días");

    // The card opens the order.
    await card(nuevos).getByRole("link").click();
    await expect(
      page.getByRole("heading", { name: `EY-${seeded.number}` }),
    ).toBeVisible();
  });

  test("email thumbnails need the order's token", async ({ page, request }) => {
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);
    const url = `/api/pedidos/${seeded.orderId}/lineas/0/miniatura`;
    expect((await request.get(url)).status()).toBe(404);
    expect(
      (await request.get(`${url}?t=wrongwrongwrongwrongwrongwrongwr`)).status(),
    ).toBe(404);
    // A valid token, but the seeded line has no design file: still 404.
    const t = signOrderToken(seeded.orderId, process.env.BETTER_AUTH_SECRET!);
    expect((await request.get(`${url}?t=${t}`)).status()).toBe(404);

    // With a design: the thumbnail, for whoever has the token, as a PNG
    // even when stored as WebP (classic Outlook can't show WebP).
    await page.goto("/");
    const webp = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 200;
      const x = c.getContext("2d")!;
      x.fillStyle = "#0b3d91";
      x.fillRect(0, 0, 400, 200);
      return c.toDataURL("image/webp");
    });
    expect(webp).toMatch(/^data:image\/webp/);
    created.designFileIds.push(await attachDesignFile(seeded.orderId, 0, webp));
    const ok = await request.get(`${url}?t=${t}`);
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toBe("image/png");
    expect((await ok.body()).subarray(1, 4).toString()).toBe("PNG");
    expect((await request.get(url)).status()).toBe(404);
  });

  test("staff preview an order's emails; customers can't", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);
    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    await page.getByRole("link", { name: "Vista previa de correos" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/pedidos/${seeded.orderId}/correos$`),
    );
    await expect(
      page.getByText(`Nuevo pedido EY-${seeded.number}`).first(),
    ).toBeVisible();
    await expect(
      page.getByText(`Recibimos tu pedido EY-${seeded.number}`),
    ).toBeVisible();
    const shop = page.frameLocator(
      'iframe[title="A la tienda · Nuevo pedido"]',
    );
    await expect(shop.getByText("Abrir en el panel")).toBeVisible();
    const customer = page.frameLocator(
      'iframe[title="Al cliente · Recibimos tu pedido"]',
    );
    await expect(customer.getByText("¿Qué sigue?")).toBeVisible();

    const other = await browser.newContext();
    const res = await other.request.get(
      `http://localhost:3000/admin/pedidos/${seeded.orderId}/correos`,
    );
    expect(res.status()).toBe(404);
    await other.close();
  });

  test("marking a refund tells the customer by email", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);
    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    await page.getByRole("button", { name: "Más acciones" }).click();
    await page
      .getByRole("menuitem", { name: /Marcar como reembolsado/ })
      .click();
    await expect(page.getByRole("dialog")).toContainText(
      "le avisamos al cliente por correo",
    );
    await page.getByRole("button", { name: "Marcar reembolsado" }).click();
    await expect(
      page.getByText(
        "Marcado como reembolsado. Le avisamos al cliente por correo.",
      ),
    ).toBeVisible();
    // The email went out: nothing to undo from the toast.
    await expect(page.getByRole("button", { name: "Deshacer" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Correo de reembolso")).toBeVisible();
    // Taking the refund back warns that the customer already knows.
    await page.getByRole("button", { name: "Más acciones" }).click();
    await page.getByRole("menuitem", { name: /Quitar reembolso/ }).click();
    await expect(
      page.getByText(/El cliente ya recibió el correo del reembolso/),
    ).toBeVisible();
    await page.goto(`/admin/pedidos/${seeded.orderId}/correos`);
    await expect(
      page
        .frameLocator('iframe[title="Al cliente · Reembolso"]')
        .getByText("Reembolsamos tu pedido"),
    ).toBeVisible();
  });

  test("the owner sees sales; staff and customers can't", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "owner");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "digital-label",
        title: "Etiquetas personalizadas",
        config: {
          material: "bopp-white",
          laminate: "matte",
          shape: "rounded",
          widthIn: 3,
          heightIn: 2,
          // Far above any real order, so this size is always in the top 5
          // whatever else staging holds this month.
          labels: 10_000_000,
        },
      },
    });
    created.orderIds.push(seeded.orderId);
    await page.goto("/admin/pedidos");
    await page.getByRole("link", { name: "Ventas" }).click();
    await expect(page).toHaveURL(/\/admin\/ventas$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Ventas" }),
    ).toBeVisible();
    // Today's seeded order counts: at least one paid order this month.
    await expect(page.getByTestId("tile-orders")).not.toContainText(
      /^Pedidos pagados0/,
    );
    await expect(page.locator(".recharts-wrapper")).toBeVisible();
    // Who bought (the seeded customer among them) and what they chose.
    const customersCard = page.getByTestId("sales-customers");
    await expect(customersCard).toContainText("Clientes");
    await expect(customersCard).toContainText("Cliente E2E");
    await expect(page.getByTestId("choices-material")).toContainText(
      "BOPP blanco",
    );
    await expect(page.getByTestId("choices-sizes")).toContainText("3 × 2 in");
    const range = page.getByTestId("sales-range");
    const thisMonth = await range.textContent();
    await page.getByRole("link", { name: "Mes pasado" }).click();
    await expect(page).toHaveURL(/periodo=mes-pasado/);
    await expect(range).not.toHaveText(thisMonth!);

    for (const role of ["staff", "customer"] as const) {
      const other = await browser.newContext();
      const signed = await signInAs(other, role);
      created.userIds.push(signed.userId);
      const res = await other.request.get("http://localhost:3000/admin/ventas");
      expect(res.status()).toBe(404);
      await other.close();
    }
  });

  test("the owner changes roles in Usuarios, effective on the next page", async ({
    browser,
    context,
    page,
  }) => {
    const { userId: ownerId } = await signInAs(context, "owner");
    created.userIds.push(ownerId);
    const customerContext = await browser.newContext();
    const { userId: customerId } = await signInAs(customerContext, "customer");
    created.userIds.push(customerId);
    const customer = await customerContext.newPage();
    expect((await customer.goto("/admin/pedidos"))?.status()).toBe(404);

    await page.goto("/admin/pedidos");
    const nav = page.getByRole("navigation", { name: "Panel" });
    await nav.getByRole("link", { name: "Usuarios" }).click();
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
    await expect(nav.getByRole("link", { name: "Usuarios" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // The owner's own row has no role menu.
    await page.getByLabel("Buscar usuarios").fill(ownerId);
    await page.getByLabel("Buscar usuarios").press("Enter");
    const self = page.getByTestId(`user-${ownerId}`);
    await expect(self).toContainText("Tú");
    await expect(self.getByRole("button")).toHaveCount(0);

    await page.getByLabel("Buscar usuarios").fill(customerId);
    await page.getByLabel("Buscar usuarios").press("Enter");
    const row = page.getByTestId(`user-${customerId}`);
    await row.getByRole("button", { name: /Rol de .*: Cliente/ }).click();
    await page.getByRole("menuitemradio", { name: "Personal" }).click();
    const confirm = page.getByTestId("role-confirm");
    await expect(confirm).toContainText("pasará de Cliente a Personal");
    await confirm.getByRole("button", { name: "Cambiar rol" }).click();
    await expect(confirm).toBeHidden();
    await expect(
      row.getByRole("button", { name: /Rol de .*: Personal/ }),
    ).toBeVisible();

    // No new sign-in needed: the panel opens on the next request, without
    // the owner's pages.
    expect((await customer.goto("/admin/pedidos"))?.status()).toBe(200);
    const staffNav = customer.getByRole("navigation", { name: "Panel" });
    await expect(staffNav.getByRole("link", { name: "Ajustes" })).toBeVisible();
    await expect(staffNav.getByRole("link", { name: "Usuarios" })).toHaveCount(
      0,
    );
    expect((await customer.goto("/admin/usuarios"))?.status()).toBe(404);
    await customerContext.close();
  });

  test("cards drag to the next column and back, never two columns away", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      paidAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
    });
    created.orderIds.push(seeded.orderId);

    await page.goto("/admin/pedidos");
    const column = (stage: string) => page.getByTestId(`board-column-${stage}`);
    const card = (stage: string) =>
      column(stage).getByTestId(`board-card-${seeded.number}`);
    // Near the heading: other tests' orders can make a column tall enough
    // that its middle sits under the toast.
    const top = { targetPosition: { x: 40, y: 20 } };
    // Cards drag once hydrated and while no change is in flight.
    const ready = (stage: string) =>
      expect(card(stage)).toHaveAttribute("draggable", "true");
    await expect(card("new")).toBeVisible();

    // Two columns away: that column doesn't take the card, and nothing
    // changes on the server (checked after a reload).
    await ready("new");
    await card("new").hover();
    await page.mouse.down();
    await column("ready").hover({ position: top.targetPosition });
    await expect(column("in_production")).toHaveAttribute("data-drop", "");
    await expect(column("ready")).not.toHaveAttribute("data-drop");
    await page.mouse.up();
    await page.reload();
    await expect(card("new")).toBeVisible();
    await expect(card("ready")).toHaveCount(0);

    // Next column: moved, with the usual email toast.
    await ready("new");
    await card("new").dragTo(column("in_production"), top);
    await expect(card("in_production")).toBeVisible();
    await expect(
      page.getByText("Le avisamos al cliente por correo"),
    ).toBeVisible();

    // Back: no email, and its undo moves it forward again, still no email.
    await ready("in_production");
    await card("in_production").dragTo(column("new"), top);
    await expect(card("new")).toBeVisible();
    await expect(page.getByText("No se envió correo")).toBeVisible();
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(card("in_production")).toBeVisible();
    await expect(
      page.getByText("Cambio deshecho. No se envió correo."),
    ).toBeVisible();
  });

  test("one header switches between the board, the finished lists and search", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);

    await page.goto("/admin/pedidos");
    const views = page.getByRole("navigation", { name: "Vistas" });
    await expect(views.getByRole("link", { name: /En curso/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByTestId("board-column-new")).toBeVisible();

    await views.getByRole("link", { name: /Entregados/ }).click();
    await expect(page).toHaveURL(/etapa=delivered/);
    await expect(page.getByTestId("board-column-new")).toHaveCount(0);

    // Old links to an open stage show the board.
    await page.goto("/admin/pedidos?etapa=in_production");
    await expect(page.getByTestId("board-column-new")).toBeVisible();

    const search = page.getByRole("searchbox", { name: "Buscar pedidos" });
    await search.fill(`EY-${seeded.number}`);
    await search.press("Enter");
    await expect(page.getByText(/resultado.* para/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: new RegExp(`EY-${seeded.number}`) }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Borrar búsqueda" }).click();
    await expect(page.getByTestId("board-column-new")).toBeVisible();
  });

  test("Recolecciones lists labels waiting for a pickup and the ones booked", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const a = await seedPaidOrder({ shipping: { postalCode: "06700" } });
    const b = await seedPaidOrder({ shipping: { postalCode: "97000" } });
    const c = await seedPaidOrder({ shipping: { postalCode: "44100" } });
    const late = await seedPaidOrder({ shipping: { postalCode: "64000" } });
    const sent = await seedPaidOrder({ shipping: { postalCode: "66220" } });
    created.orderIds.push(
      a.orderId,
      b.orderId,
      c.orderId,
      late.orderId,
      sent.orderId,
    );
    // Booked for a day that passed: the carrier didn't come.
    await seedShipment(late.orderId, {
      trackingNumber: "E2EOVERDUE1",
      pickup: {
        date: "2000-01-03",
        timeFrom: 9,
        timeTo: 18,
        confirmation: "PKP-OLD",
      },
    });
    // Marked "Enviado" (dropped at a branch): nothing to pick up.
    await seedShipment(sent.orderId, { trackingNumber: "E2ESENT0001" });
    await setStage(sent.orderId, "ready");
    await seedShipment(a.orderId, { trackingNumber: "E2EWAIT0001" });
    await seedShipment(b.orderId, { trackingNumber: "E2EWAIT0002" });
    await seedShipment(c.orderId, {
      trackingNumber: "E2EBOOKED01",
      pickup: {
        date: "2999-01-04",
        timeFrom: 9,
        timeTo: 18,
        confirmation: "PKP-E2E",
      },
    });

    await page.goto("/admin/recolecciones");
    const waiting = page.getByTestId("pickups-waiting");
    await expect(waiting).toContainText("E2EWAIT0001");
    await expect(waiting).toContainText("E2EWAIT0002");
    await expect(waiting).not.toContainText("E2EBOOKED01");
    await expect(waiting).not.toContainText("E2ESENT0001");
    await expect(
      waiting.getByRole("listitem").filter({ hasText: "E2EOVERDUE1" }),
    ).toContainText("Recolección vencida");
    const booked = page.getByTestId("pickups-booked");
    await expect(booked).toContainText("E2EBOOKED01");
    await expect(booked).toContainText("confirmación PKP-E2E");

    // Everything waiting starts selected; unchecking updates the button.
    const book = page.getByTestId("book-pickup");
    const before = await book.textContent();
    await waiting
      .getByRole("listitem")
      .filter({ hasText: "E2EWAIT0001" })
      .getByRole("checkbox")
      .uncheck();
    await expect(book).not.toHaveText(before ?? "");
    await expect(book).toContainText(/caja/);

    // The order page links here instead of booking on its own.
    await page.goto(`/admin/pedidos/${a.orderId}`);
    await expect(
      page.getByRole("link", { name: "Programar en Recolecciones" }),
    ).toHaveAttribute("href", "/admin/recolecciones");
  });

  test("staff mark a shipping order as sent with tracking, and the customer sees it", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      shipping: { postalCode: "64000" },
      paidAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
    });
    created.orderIds.push(seeded.orderId);

    // The order page says which carrier and boxes the shipping was quoted for.
    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    const quote = page.getByTestId("admin-shipping-quote");
    await expect(quote).toContainText(
      "Estafeta · Estafeta Terrestre · Estándar, ~3 días",
    );
    await expect(quote).toContainText("1 × caja tabloide 46 × 31 × 10 cm");

    // The label block: blocked or ready to generate (depends on Ajustes →
    // Envío's origin), then, with a label, print / track / pickup / cancel.
    await expect(page.getByTestId("generate-label")).toBeVisible();
    await seedShipment(seeded.orderId);
    await page.reload();
    const label = page.getByTestId("shipment-label");
    await expect(page.getByTestId("shipment-tracking")).toHaveText(
      "E2E123456789",
    );
    await expect(
      label.getByRole("link", { name: /Imprimir guía/ }),
    ).toHaveAttribute("href", "https://example.com/guia.pdf");
    await expect(
      label.getByRole("link", { name: "Rastrear envío" }),
    ).toBeVisible();
    await expect(
      label.getByRole("link", { name: "Programar en Recolecciones" }),
    ).toBeVisible();
    await expect(
      label.getByRole("button", { name: "Cancelar guía" }),
    ).toBeVisible();
    await expect(page.getByTestId("generate-label")).toHaveCount(0);

    await page.goto("/admin/pedidos");
    const card = (stage: string) =>
      page
        .getByTestId(`board-column-${stage}`)
        .getByTestId(`board-card-${seeded.number}`);
    await expect(card("new")).toContainText("Envío · CP 64000");
    await card("new")
      .getByRole("button", { name: "Pasar a producción" })
      .click();
    // With a live guía, Estafeta's scans ship it: no button, no drop.
    await expect(
      card("in_production").getByTestId("board-automatic"),
    ).toBeVisible();
    await expect(
      card("in_production").getByRole("button", {
        name: "Marcar como enviado",
      }),
    ).toHaveCount(0);

    // By hand only from the order page's ⋯, with a reason.
    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    await expect(page.getByTestId("tracking-status")).toContainText(
      "Automático: pasa a Enviado",
    );
    await page.getByRole("button", { name: "Más acciones" }).click();
    await page.getByTestId("manual-move").click();
    const manual = page.getByRole("dialog", {
      name: "Marcar como enviado a mano",
    });
    await expect(manual.getByTestId("manual-move-confirm")).toBeDisabled();
    await manual.getByLabel("La paquetería no escaneó el paquete").check();
    await manual.getByTestId("manual-move-confirm").click();
    await expect(page.getByTestId("current-stage")).toHaveText("Enviado");
    await expect(
      page.getByText("a mano: La paquetería no escaneó el paquete").first(),
    ).toBeVisible();

    // Without a guía a shipping order hasn't shipped: the board points to
    // generating it (no button, no drop); by hand only from ⋯ with a reason.
    const other = await seedPaidOrder({
      shipping: { postalCode: "66220" },
      paidAt: new Date(Date.now() - 364 * 24 * 60 * 60 * 1000),
    });
    created.orderIds.push(other.orderId);
    await page.goto("/admin/pedidos");
    const otherCard = (stage: string) =>
      page
        .getByTestId(`board-column-${stage}`)
        .getByTestId(`board-card-${other.number}`);
    await otherCard("new")
      .getByRole("button", { name: "Pasar a producción" })
      .click();
    await expect(
      otherCard("in_production").getByTestId("board-needs-label"),
    ).toBeVisible();
    await expect(
      otherCard("in_production").getByRole("button", {
        name: "Marcar como enviado",
      }),
    ).toHaveCount(0);
    await page.goto(`/admin/pedidos/${other.orderId}`);
    await expect(page.getByTestId("needs-label")).toBeVisible();
    await page.getByRole("button", { name: "Más acciones" }).click();
    await page.getByTestId("manual-move").click();
    const dialog = page.getByRole("dialog", {
      name: "Marcar como enviado a mano",
    });
    await dialog.getByLabel("Lo enviamos por otra paquetería").check();
    // Filled in from the quote; the guía is typed.
    await expect(dialog.getByLabel("Paquetería", { exact: true })).toHaveValue(
      "Estafeta",
    );
    await expect(dialog.getByLabel("Número de guía")).toHaveValue("");
    await dialog.getByLabel("Número de guía").fill("ABC123");
    await dialog.getByTestId("manual-move-confirm").click();
    await expect(page.getByTestId("current-stage")).toHaveText("Enviado");
    await page.goto("/admin/pedidos");
    await expect(otherCard("ready")).toBeVisible();

    // Delivered, then undone back to "Enviado": the tracking stays.
    await otherCard("ready")
      .getByRole("button", { name: "Marcar como entregado" })
      .click();
    await expect(otherCard("ready")).toHaveCount(0);
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(otherCard("ready")).toBeVisible();

    const customer = await browser.newContext();
    await customer.addCookies([
      {
        name: "ey_guest",
        value: seeded.guestId,
        domain: "localhost",
        path: "/",
      },
    ]);
    const customerPage = await customer.newPage();
    await customerPage.goto(`/pedido/${seeded.orderId}`);
    await expect(customerPage.getByTestId("order-status")).toContainText(
      "va en camino",
    );
    await expect(customerPage.getByText("Guía: E2E123456789")).toBeVisible();
    await customer.close();
  });

  test("staff download the print and cut files of a digital label line", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "digital-label",
        title: "Etiquetas personalizadas",
        config: {
          material: "satin-gloss",
          laminate: "none",
          shape: "rounded",
          widthIn: 3,
          heightIn: 2,
          unit: "in",
          labels: 500,
          // No design_file row: the PDF gets "place by hand" placeholders.
          design: {
            designFileId: crypto.randomUUID(),
            fileName: "logo.pdf",
            format: "pdf",
          },
        },
      },
    });
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    const box = page.getByTestId("print-files-0");
    await expect(
      box.getByRole("region", { name: "Archivos de impresión" }),
    ).toContainText("Planilla (PDF)");
    await expect(
      box.getByRole("region", { name: "Diseño del cliente" }),
    ).toContainText("logo.pdf");
    await expect(box).toContainText(/Imprime\s*\d+ planillas/);
    await expect(box).toContainText("A color");
    // A seeded line has no frozen planilla, like orders from before it.
    await expect(box).toContainText("usa los ajustes actuales");

    const base = `/api/admin/pedidos/${seeded.orderId}/lineas/0`;
    const plt = await page.request.get(`${base}/corte.plt`);
    expect(plt.status()).toBe(200);
    const text = await plt.text();
    expect(text).toMatch(
      /^CR;NAMEEY-\d+-1 Etiquetas personalizadasCut\.plt;SIZE\d+Bytes;COR\d+;SC1;MN4;MK1;MR1;TB25;16472,10376,400,400;CT1; {1025}IN;PA;/,
    );
    expect(text.endsWith("PU16472,0;!PG;END;")).toBe(true);
    expect(plt.headers()["content-disposition"]).toContain(".plt");

    const pdf = await page.request.get(`${base}/planilla.pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    // Anyone else: not found.
    const customer = await browser.newContext();
    const res = await customer.request.get(
      `http://localhost:3000${base}/corte.plt`,
    );
    expect(res.status()).toBe(404);
    await customer.close();
  });

  test("staff download the sheet of a laser label line", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "laser-label",
        title: "Etiquetas láser personalizadas",
        config: {
          formatId: "30",
          print: "bw",
          fit: "contain",
          labels: 300,
          // No design_file row: the sheet gets placeholders.
          design: {
            designFileId: crypto.randomUUID(),
            fileName: "logo.png",
            format: "png",
          },
        },
      },
      // Saved before the one-per-line cap: paid twice over.
      quantity: 2,
    });
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    const box = page.getByTestId("print-files-0");
    await expect(
      box.getByRole("region", { name: "Archivos de impresión" }),
    ).toContainText("Hoja (PDF)");
    await expect(
      box.getByRole("region", { name: "Diseño del cliente" }),
    ).toContainText("logo.png");
    await expect(box).toContainText(/Imprime\s*\d+ hojas\(2 × \d+\)/);
    await expect(box).toContainText("30 por hoja");
    await expect(box).toContainText("Blanco y negro");
    await expect(box).toContainText("Imprime al 100 %");

    const url = `/api/admin/pedidos/${seeded.orderId}/lineas/0/hoja.pdf`;
    const pdf = await page.request.get(url);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect(pdf.headers()["content-disposition"]).toContain("BN.pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    const customer = await browser.newContext();
    const res = await customer.request.get(`http://localhost:3000${url}`);
    expect(res.status()).toBe(404);
    await customer.close();
  });

  test("staff save adjusted versions of a laser sheet and download any of them", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "laser-label",
        title: "Etiquetas láser personalizadas",
        config: {
          formatId: "80",
          print: "color",
          fit: "cover",
          labels: 80,
          design: {
            designFileId: crypto.randomUUID(),
            fileName: "logo.png",
            format: "png",
          },
        },
      },
    });
    created.orderIds.push(seeded.orderId);
    const url = `/api/admin/pedidos/${seeded.orderId}/lineas/0/hoja.pdf`;

    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    const versions = page.getByTestId("sheet-versions-0");
    await versions.getByTestId("sheet-adjust-open").click();
    const dialog = page.getByRole("dialog", { name: "Ajustar impresión" });
    await expect(dialog.getByTestId("adjusted-sheet")).toBeVisible();
    const save = dialog.getByTestId("adjust-save");
    await expect(save).toBeDisabled();
    await dialog.getByRole("button", { name: "Mover a la derecha" }).click();
    await dialog.getByRole("button", { name: "Mover a la derecha" }).click();
    await dialog.getByTestId("adjust-bleed").fill("0.75");
    await dialog.getByTestId("adjust-bleed").press("Enter");
    await expect(dialog.getByTestId("adjust-summary")).toHaveText(
      "→ 0.5 mm · sangrado 0.75 mm",
    );
    const download = page.waitForEvent("download");
    await save.click();
    expect((await download).suggestedFilename()).toContain("ajuste 1");
    await expect(dialog).toBeHidden();
    await expect(versions.getByTestId("sheet-version-1")).toContainText(
      "Ajuste 1 · → 0.5 mm · sangrado 0.75 mm",
    );
    await expect(versions.getByTestId("sheet-download-latest")).toHaveText(
      /Ajuste 1/,
    );

    // The next one starts from the newest; back to the original is Ajuste 2.
    await versions.getByTestId("sheet-adjust-open").click();
    await expect(dialog.getByTestId("adjust-x")).toHaveValue("0.5");
    await dialog.getByRole("button", { name: "Como el original" }).click();
    await expect(dialog.getByTestId("adjust-summary")).toHaveText(
      "Sin cambios",
    );
    const second = page.waitForEvent("download");
    await dialog.getByTestId("adjust-save").click();
    await second;
    await expect(versions.getByTestId("sheet-version-2")).toContainText(
      "Ajuste 2 · Sin cambios",
    );
    await expect(versions.getByTestId("sheet-version-0")).toContainText(
      "Original",
    );

    const old = await page.request.get(`${url}?ajuste=1`);
    expect(old.status()).toBe(200);
    expect(old.headers()["content-disposition"]).toContain("ajuste 1.pdf");
    expect((await page.request.get(`${url}?ajuste=3`)).status()).toBe(404);
    expect((await page.request.get(`${url}?ajuste=x`)).status()).toBe(404);
  });

  test("staff save adjusted planillas (space and bleed) with matching cut files", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "digital-label",
        title: "Etiquetas personalizadas",
        config: {
          material: "satin-gloss",
          laminate: "none",
          shape: "rounded",
          widthIn: 3,
          heightIn: 2,
          unit: "in",
          labels: 500,
          design: {
            designFileId: crypto.randomUUID(),
            fileName: "logo.pdf",
            format: "pdf",
          },
        },
      },
    });
    created.orderIds.push(seeded.orderId);
    const base = `/api/admin/pedidos/${seeded.orderId}/lineas/0`;

    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    const versions = page.getByTestId("planilla-versions-0");
    await versions.getByTestId("planilla-adjust-open").click();
    const dialog = page.getByRole("dialog", { name: "Ajustar planilla" });
    await expect(dialog.getByTestId("planilla-preview")).toBeVisible();
    const save = dialog.getByTestId("planilla-save");
    await expect(save).toBeDisabled();
    await dialog.getByTestId("planilla-gap").fill("4");
    await dialog.getByTestId("planilla-gap").press("Enter");
    await dialog.getByTestId("planilla-bleed").fill("2");
    await dialog.getByTestId("planilla-bleed").press("Enter");
    await expect(dialog.getByTestId("planilla-summary")).toHaveText(
      "Separación 4 mm · sangrado 2 mm",
    );
    // The bleed never passes half the space.
    await dialog.getByTestId("planilla-bleed").fill("3");
    await dialog.getByTestId("planilla-bleed").press("Enter");
    await expect(dialog.getByTestId("planilla-bleed")).toHaveValue("2");
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(versions.getByTestId("planilla-version-1")).toContainText(
      "Ajuste 1 · Separación 4 mm · sangrado 2 mm",
    );
    await expect(versions.getByTestId("planilla-download-latest")).toHaveText(
      /Ajuste 1/,
    );
    // The counts above follow the version the buttons download.
    await expect(page.getByTestId("print-files-0")).toContainText(
      /por planilla · Ajuste 1/,
    );

    // Each version has its own planilla and cut file; the cut follows it.
    const pdf = await page.request.get(`${base}/planilla.pdf?ajuste=1`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-disposition"]).toContain("ajuste 1.pdf");
    const cut = await page.request.get(`${base}/corte.plt?ajuste=1`);
    expect(cut.status()).toBe(200);
    expect(cut.headers()["content-disposition"]).toContain("ajuste 1.plt");
    const originalCut = await (
      await page.request.get(`${base}/corte.plt`)
    ).text();
    expect(await cut.text()).not.toBe(originalCut);
    expect(
      (await page.request.get(`${base}/planilla.pdf?ajuste=2`)).status(),
    ).toBe(404);
    expect(
      (await page.request.get(`${base}/corte.plt?ajuste=x`)).status(),
    ).toBe(404);
  });

  test("staff make test print files from both designers; customers see no button", async ({
    browser,
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const sampleButton = page
      .getByTestId("print-sample")
      .filter({ visible: true });
    const dialog = page.getByTestId("print-sample-dialog");

    // Digital: a 2 × 2 in circle → planilla PDF and cut file.
    await page.goto("/etiquetas-para-productos");
    await page.waitForLoadState("networkidle");
    await expect(sampleButton).toBeDisabled();
    await page.getByTestId("file-input").setInputFiles({
      name: "circulo.pdf",
      mimeType: "application/pdf",
      buffer: makePdf(144, 144),
    });
    await page.getByRole("button", { name: "Círculo", exact: true }).click();
    await sampleButton.click();
    await expect(dialog).toContainText("circulo.pdf");
    await expect(dialog).toContainText("Ø 2 in");
    await expect(dialog).toContainText(/Imprime\s*\d+ planillas/);
    await dialog.getByRole("button", { name: "Generar archivos" }).click();
    const plt = dialog.getByRole("link", { name: "Descargar" }).nth(1);
    await expect(dialog).toContainText("Prueba 2 in Círculo.pdf");
    // Headless Chrome may also download the PDF preview: wait for the cut.
    const download = page.waitForEvent("download", (d) =>
      d.suggestedFilename().endsWith(".plt"),
    );
    await plt.click();
    expect((await download).suggestedFilename()).toBe(
      "Prueba 2 in Círculo.plt",
    );

    // The planilla correction, as on orders: more space between labels.
    await dialog.getByRole("button", { name: "Volver a los datos" }).click();
    const planilla = dialog.getByTestId("print-sample-planilla");
    await expect(planilla.getByTestId("planilla-preview")).toBeVisible();
    for (let i = 0; i < 4; i++)
      await planilla.getByRole("button", { name: "Más separación" }).click();
    await expect(planilla.getByTestId("planilla-summary")).toHaveText(
      "Separación 3 mm · sangrado 1 mm",
    );
    await dialog.getByRole("button", { name: "Generar archivos" }).click();
    await expect(dialog).toContainText("Prueba 2 in Círculo ajuste G3 S1.pdf");
    await page.keyboard.press("Escape");

    // Laser: one letter sheet.
    await page.goto("/etiquetas-en-hoja");
    await page.waitForLoadState("networkidle");
    await page.getByTestId("file-input").setInputFiles({
      name: "logo-3x2.pdf",
      mimeType: "application/pdf",
      buffer: makePdf(216, 144),
    });
    await expect(page.getByTestId("file-card")).toContainText("logo-3x2.pdf");
    await sampleButton.click();
    await expect(dialog).toContainText("50 por hoja");
    await expect(dialog).toContainText("Blanco y negro");
    await dialog.getByRole("button", { name: "Generar archivos" }).click();
    await expect(dialog).toContainText("Prueba 50 por hoja BN.pdf");
    await expect(dialog.locator("iframe")).toBeVisible();

    // The same correction as on orders, to try a printer before an order.
    await dialog.getByRole("button", { name: "Volver a los datos" }).click();
    const adjust = dialog.getByTestId("print-sample-adjust");
    await expect(adjust.getByTestId("adjusted-sheet")).toBeVisible();
    await adjust.getByRole("button", { name: "Mover a la izquierda" }).click();
    await adjust.getByRole("button", { name: "Más sangrado" }).click();
    await expect(adjust.getByTestId("adjust-summary")).toHaveText(
      "← 0.25 mm · sangrado 0.25 mm",
    );
    await dialog.getByRole("button", { name: "Generar archivos" }).click();
    await expect(dialog).toContainText(
      "Prueba 50 por hoja BN ajuste X-0.25 S0.25.pdf",
    );

    // Customers and guests never get the button.
    const customer = await browser.newContext();
    const signed = await signInAs(customer, "customer");
    created.userIds.push(signed.userId);
    const other = await customer.newPage();
    await other.goto("/etiquetas-para-productos");
    await other.waitForLoadState("networkidle");
    await other.getByTestId("file-input").setInputFiles({
      name: "circulo.pdf",
      mimeType: "application/pdf",
      buffer: makePdf(144, 144),
    });
    await expect(other.getByTestId("file-card")).toBeVisible();
    await expect(other.getByTestId("print-sample")).toHaveCount(0);
    await customer.close();
  });

  test("staff see the picture of a Tienda product in an order", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    const seeded = await seedPaidOrder({
      line: {
        kind: "catalog",
        config: { slug: "hojas-laser", variantId: "30" },
        title: "Hojas de etiquetas láser",
      },
    });
    created.orderIds.push(seeded.orderId);

    await page.goto(`/admin/pedidos/${seeded.orderId}`);
    await expect(
      page.getByTestId("cart-line-image").locator("svg"),
    ).toBeVisible();
  });

  test("an emailed order link opens on any device, a forged one doesn't", async ({
    page,
  }) => {
    const seeded = await seedPaidOrder();
    created.orderIds.push(seeded.orderId);
    const token = signOrderToken(
      seeded.orderId,
      process.env.BETTER_AUTH_SECRET!,
    );

    // No guest cookie and no session: only the signed link opens it.
    await page.goto(`/pedido/${seeded.orderId}?t=${token}`);
    await expect(page.getByTestId("order-status")).toHaveText(
      "Pago recibido. Te avisaremos cuando tu pedido entre a producción.",
    );
    const forged = await page.goto(
      `/pedido/${seeded.orderId}?t=${"x".repeat(token.length)}`,
    );
    expect(forged?.status()).toBe(404);
  });
});
