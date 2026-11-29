import { expect, test } from "@playwright/test";
import { addPiece, catalogPath, open, register, watchProblems } from "./helpers";

test("alta con foto, catálogo público y venta en móvil", async ({ page, browser }) => {
  const noProblems = watchProblems(page);
  await register(page, "Tienda E2E");
  await addPiece(page, "Lámpara E2E");

  // Public catalog in a separate, signed-out context.
  const catalog = await catalogPath(page);
  const visitor = await browser.newContext();
  const publicPage = await visitor.newPage();
  const noPublicProblems = watchProblems(publicPage);
  const response = await open(publicPage, catalog);
  expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  await expect(publicPage.getByRole("heading", { name: "Lámpara E2E" })).toBeVisible();
  const photo = publicPage.locator("article img").first();
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(publicPage.getByText("$100")).toHaveCount(0); // cost is never public
  // Navigate by the link's href: activating this Link in headless mobile
  // emulation occasionally does not navigate (open finding, see README).
  const productHref = await publicPage.getByRole("link", { name: "Ver y compartir pieza" }).getAttribute("href");
  expect(productHref).toMatch(/^\/catalogo\/.+\/productos\/.+/);
  await open(publicPage, productHref!);
  const productUrl = publicPage.url();
  await expect(publicPage.getByRole("heading", { name: "Detalles de la pieza" })).toBeVisible();
  const detailPhoto = publicPage.locator("main article img").first();
  await expect
    .poll(() => detailPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
      timeout: 10_000,
    })
    .toBe(true);

  // Sell from the inventory card, as an owner would.
  await open(page, "/app/inventario");
  await page.getByRole("link", { name: "Registrar venta" }).click();
  await page.waitForURL(/\/app\/ventas\?producto=/);
  await open(page, page.url(), "form.sale-form");
  await expect(page.getByLabel("Pieza disponible")).toHaveValue(/.+/);
  await expect(page.getByLabel("Importe final (MXN)")).toHaveValue("250.00");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Registrar venta" }).click();
  // The app lands on ?venta=1 and FlashNotice then drops the parameter.
  await expect(page.getByText("Venta registrada.").first()).toBeVisible();
  await expect(page).toHaveURL(/\/app\/ventas/);

  // The sold piece leaves the public catalog and its page at once.
  await publicPage.goto(catalog);
  await expect(publicPage.getByRole("heading", { name: "Lámpara E2E" })).toHaveCount(0);
  await publicPage.goto(productUrl);
  await expect(publicPage.getByRole("heading", { name: "Esta pieza ya no está disponible" })).toBeVisible();

  noPublicProblems();
  await visitor.close();
  noProblems();
});

test("una pestaña que muestra otro negocio no puede vender en el activo", async ({ page, context }) => {
  const noProblems = watchProblems(page, [/status of 409/]);
  await register(page, "Tienda A");
  await addPiece(page, "Silla A", "300");
  await open(page, "/app/ventas", "form.sale-form");
  await page.getByLabel("Pieza disponible").selectOption({ index: 1 });

  // Another tab creates (and thereby selects) a second business.
  const other = await context.newPage();
  await other.goto("/app/negocios");
  const created = await other.request.post("/api/negocios", {
    data: { name: "Tienda B", requestKey: crypto.randomUUID() },
  });
  expect(created.status()).toBe(201);
  await other.close();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Registrar venta" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Cambiaste de negocio" })).toBeVisible();
  await expect(page.getByLabel("Pieza disponible")).not.toHaveValue("");
  noProblems();
});
