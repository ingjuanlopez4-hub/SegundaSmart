import { expect, test } from "@playwright/test";
import { open } from "./helpers";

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
