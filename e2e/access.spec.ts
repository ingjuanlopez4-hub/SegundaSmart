import { expect, test } from "@playwright/test";
import { open, register } from "./helpers";

test("acceso y registro en una pantalla estrecha", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "/", "form");
  await page.screenshot({ path: test.info().outputPath("mobile.png") });
  const enter = page.getByRole("button", { name: "Entrar" });
  await expect(enter).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await enter.click();
  await expect(page.locator("#email")).toBeFocused();
  await expect(page.locator('input[aria-invalid="true"]')).toHaveCount(2);
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await page.getByRole("link", { name: "Crea tu negocio" }).click();
  await expect(page.getByRole("heading", { name: "Crea tu negocio" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button", { name: "Crear mi negocio" }).click();
  await expect(page.locator('input[aria-invalid="true"]')).toHaveCount(4);
  await page.getByRole("link", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
});

test("el escaparate y el formulario comparten la vista de escritorio", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const route of ["/login", "/registro"]) {
    const artwork =
      route === "/login" ? page.waitForResponse((response) => response.url().endsWith("/escaparate.svg")) : null;
    await open(page, route, "form");
    if (artwork) expect((await artwork).ok()).toBeTruthy();
    const brand = page.locator(".brand");
    const form = page.locator("form");
    await expect(brand).toBeInViewport();
    await expect(form).toBeInViewport({ ratio: 1 });
    const left = await brand.boundingBox();
    const right = await form.boundingBox();
    expect(left!.x + left!.width).toBeLessThan(right!.x);
    await page.screenshot({ path: test.info().outputPath(route.slice(1) + ".png") });
  }
});

test("Salir avisa del fallo y permite cerrar la sesión al reintentar", async ({ page }) => {
  await register(page, "Tienda de prueba");
  await open(page, "/app", "button.link-button");
  const exit = page.getByRole("button", { name: "Salir", exact: true });
  const alert = page.getByRole("alert").filter({ hasText: "No pudimos confirmar el cierre" });
  await expect(alert).toHaveCount(0);
  const request = page.waitForEvent("request", (req) => req.url().endsWith("/api/auth/logout"));
  let release!: () => void;
  const hold = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    "**/api/auth/logout",
    async (route) => {
      await hold;
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  await exit.click();
  await request;
  await expect(page.getByRole("button", { name: "Saliendo…" })).toBeDisabled();
  release();
  await expect(alert).toBeInViewport({ ratio: 1 });
  const brand = await page.locator(".app-header .brand").boundingBox();
  expect((await alert.boundingBox())!.y).toBeGreaterThanOrEqual(brand!.y + brand!.height);
  await test.info().attach("Aviso de cierre", { body: await page.screenshot(), contentType: "image/png" });
  await exit.click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
});

test("revisar la contraseña conserva el valor y no envía el formulario", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const route of ["/login", "/registro"]) {
    await open(page, route, "form");
    const password = page.locator("#password");
    await expect(password).toHaveAttribute("type", "password");
    await password.fill("ejemplo de prueba");
    await page.getByRole("button", { name: "Mostrar contraseña" }).click({ timeout: 3000 });
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ocultar contraseña" }).press("Enter");
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveValue("ejemplo de prueba");
    await expect(page.locator("#form-error")).toHaveCount(0);
    await password.clear();
    await page.screenshot({ path: test.info().outputPath(route.slice(1) + "-mobile.png"), fullPage: true });
  }
});
