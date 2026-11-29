import { expect, type Page } from "@playwright/test";
import path from "node:path";

export const photo = path.join(__dirname, "fixtures", "pieza.jpg");

/**
 * Navigates and waits until React has hydrated `selector`. Acting earlier hits
 * the static HTML: change/click handlers are not attached yet.
 */
export async function open(page: Page, url: string, selector = "main") {
  const response = await page.goto(url);
  await waitForHydration(page, selector);
  return response;
}

export async function waitForHydration(page: Page, selector = "main") {
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return !!element && Object.keys(element).some((key) => key.startsWith("__reactFiber"));
  }, selector);
}

/**
 * Fails the test on console errors, uncaught exceptions or CSP violations.
 * `expected` lists console messages a test provokes on purpose (e.g. a 409).
 */
export function watchProblems(page: Page, expected: RegExp[] = []) {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !expected.some((pattern) => pattern.test(message.text())))
      problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`exception: ${error.message}`));
  return () => expect(problems).toEqual([]);
}

export async function register(page: Page, businessName: string) {
  // A distinct client IP per test keeps repeated runs under the per-IP registration limit.
  await page.context().setExtraHTTPHeaders({ "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250) + 1}` });
  await open(page, "/registro", "form");
  await page.getByLabel("Tu nombre").fill("Persona QA");
  await page.getByLabel("Nombre del negocio").fill(businessName);
  await page.getByLabel("Correo").fill(`qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`);
  await page.getByLabel("Contraseña").fill("Local-E2E-QA!2026");
  await page.getByRole("button", { name: "Crear mi negocio" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

export async function addPiece(page: Page, name: string, price = "250") {
  await open(page, "/app/productos/nuevo", "form");
  await page.getByLabel("Fotografía principal").setInputFiles(photo);
  // The worker resizes and re-encodes the photo before showing the preview.
  await expect(page.getByAltText("Vista previa de la pieza")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Nombre de la pieza").fill(name);
  await page.getByLabel("Categoría").fill("Hogar");
  await page.getByLabel("Estado físico").selectOption("Buen estado");
  await page.getByLabel("Costo (MXN)").fill("100");
  await page.getByLabel("Precio de venta (MXN)").fill(price);
  await page.getByLabel("Descripción").fill("Pieza de prueba automatizada en buen estado.");
  await page.getByRole("button", { name: "Guardar pieza" }).click();
  await expect(page).toHaveURL(/\/app\/inventario/);
  await expect(page.getByText("Pieza registrada").first()).toBeVisible();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

export async function catalogPath(page: Page) {
  await open(page, "/app");
  const href = await page.getByRole("link", { name: /Abrir mi catálogo/ }).getAttribute("href");
  expect(href).toMatch(/^\/catalogo\//);
  return href!;
}
