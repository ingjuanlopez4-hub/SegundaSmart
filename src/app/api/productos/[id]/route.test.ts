import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import { db } from "@/lib/db";
import { getPublicProduct } from "@/lib/public-products";

const mocks = vi.hoisted(() => ({ session: vi.fn(), store: vi.fn(), removeNew: vi.fn(), removeOld: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireApiUser: mocks.session }));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});
vi.mock("@/lib/photo-storage", () => ({ storeProductPhoto: mocks.store, removeProductPhoto: mocks.removeOld }));

import { PATCH } from "./route";

let businessId: string, productId: string, slug: string, version: string, jpeg: Buffer;
const createdAt = new Date("2026-01-01");

beforeAll(async () => {
  jpeg = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#369" } }).jpeg().toBuffer();
});
beforeEach(async () => {
  vi.clearAllMocks();
  slug = crypto.randomUUID();
  ({ id: businessId } = await db.business.create({ data: { slug, name: "Prueba" } }));
  mocks.session.mockResolvedValue({ businessId });
  mocks.store.mockResolvedValue({ url: "/uploads/nueva.jpg", remove: mocks.removeNew });
  mocks.removeOld.mockResolvedValue(true);
  mocks.removeNew.mockResolvedValue(undefined);
  const product = await db.product.create({ data: {
    businessId, createdAt, reference: "PZ-024", name: "Chamarra", category: "Ropa",
    condition: "Buen estado", description: "Mezclilla azul", photoPath: "/uploads/vieja.jpg",
    costCents: 15000, priceCents: 35000,
  } });
  productId = product.id;
  version = product.updatedAt.toISOString();
});
afterAll(() => db.$disconnect());

function edit(overrides: Record<string, string> = {}, photo?: File, id = productId) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    version, name: "Chamarra de mezclilla", category: "Ropa", condition: "Con detalles",
    defects: "Botón flojo", description: "Mezclilla azul talla M", cost: "120", price: "320", suggestedPrice: "", ...overrides,
  })) form.set(key, value);
  form.set("photo", photo ?? new File([], "", { type: "application/octet-stream" }));
  return PATCH(new Request(`http://localhost/api/productos/${id}`, { method: "PATCH", body: form }), { params: Promise.resolve({ id }) });
}

it("guarda los cambios, conserva referencia y alta, y el catálogo los muestra", async () => {
  const response = await edit();
  expect(response.status).toBe(200);
  const product = await db.product.findUniqueOrThrow({ where: { id: productId } });
  expect(product).toMatchObject({
    name: "Chamarra de mezclilla", condition: "Con detalles", defects: "Botón flojo",
    description: "Mezclilla azul talla M", costCents: 12000, priceCents: 32000, suggestedCents: null,
    reference: "PZ-024", createdAt, photoPath: "/uploads/vieja.jpg", status: "AVAILABLE",
  });
  expect(await getPublicProduct(db, slug, productId)).toMatchObject({ name: "Chamarra de mezclilla", priceCents: 32000 });
  expect(mocks.store).not.toHaveBeenCalled();
  expect(mocks.removeOld).not.toHaveBeenCalled();
  expect(await db.sale.count({ where: { productId } })).toBe(0);
});

it("reemplaza la foto y borra la anterior solo después de guardar", async () => {
  const response = await edit({}, new File([jpeg], "foto.jpg", { type: "image/jpeg" }));
  expect(response.status).toBe(200);
  expect(mocks.store).toHaveBeenCalledWith(businessId, expect.any(Uint8Array), "jpg");
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).photoPath).toBe("/uploads/nueva.jpg");
  expect(mocks.removeOld).toHaveBeenCalledWith(businessId, "/uploads/vieja.jpg");
  expect(mocks.removeNew).not.toHaveBeenCalled();
});

it("rechaza una foto inválida sin guardar nada", async () => {
  const response = await edit({}, new File([new Uint8Array([1, 2, 3])], "foto.jpg", { type: "image/jpeg" }));
  expect(response.status).toBe(422);
  expect(mocks.store).not.toHaveBeenCalled();
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).name).toBe("Chamarra");
});

it("solo acepta una de dos ediciones simultáneas sobre la misma versión", async () => {
  const results = await Promise.all([edit({ price: "300" }), edit({ price: "310" })]);
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  const priceCents = results[0].ok ? 30000 : 31000;
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).priceCents).toBe(priceCents);
});

it("rechaza una versión obsoleta y descarta la foto nueva", async () => {
  await db.product.update({ where: { id: productId }, data: { priceCents: 36000 } });
  const response = await edit({}, new File([jpeg], "foto.jpg", { type: "image/jpeg" }));
  expect(response.status).toBe(409);
  expect(mocks.removeNew).toHaveBeenCalledTimes(1);
  expect(mocks.removeOld).not.toHaveBeenCalled();
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).priceCents).toBe(36000);
});

it("impide editar sin sesión, en otro negocio, apartadas y vendidas", async () => {
  mocks.session.mockResolvedValueOnce(null);
  expect((await edit()).status).toBe(401);
  const { id: other } = await db.business.create({ data: { slug: crypto.randomUUID(), name: "Ajeno" } });
  mocks.session.mockResolvedValueOnce({ businessId: other });
  expect((await edit()).status).toBe(404);
  await db.reservation.create({ data: { productId, holder: "Cliente", paidCents: 10000, version: "1" } });
  expect((await edit()).status).toBe(409);
  await db.reservation.delete({ where: { productId } });
  const sold = await db.product.update({ where: { id: productId }, data: { status: "SOLD" } });
  expect((await edit({ version: sold.updatedAt.toISOString() })).status).toBe(409);
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).name).toBe("Chamarra");
});

it("conserva el costo asignado por la paca", async () => {
  const bale = await db.bale.create({ data: { businessId, name: "Paca 1", quantity: 2, investment: 30000 } });
  await db.baleItem.create({ data: { productId, baleId: bale.id, position: 0 } });
  const current = await db.product.findUniqueOrThrow({ where: { id: productId } });
  expect((await edit({ version: current.updatedAt.toISOString(), cost: "1" })).status).toBe(200);
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).costCents).toBe(15000);
});

it.each([
  [{ name: "A" }, "Escribe el nombre del producto"],
  [{ condition: "Con detalles", defects: "" }, "Describe los defectos visibles de la pieza"],
  [{ price: "0" }, "El precio debe ser mayor a cero"],
  [{ version: "ayer" }, "Recarga la pieza antes de guardar"],
])("valida los datos en el servidor %#", async (overrides, message) => {
  const response = await edit(overrides);
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ error: message });
});

it("responde 404 a identificadores inválidos o inexistentes", async () => {
  expect((await edit({}, undefined, "no-es-un-id")).status).toBe(404);
  expect((await edit({}, undefined, "c" + "0".repeat(24))).status).toBe(404);
});

it("responde aunque falle el borrado de la foto anterior", async () => {
  mocks.removeOld.mockRejectedValueOnce(new Error("Blob no disponible"));
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const response = await edit({}, new File([jpeg], "foto.jpg", { type: "image/jpeg" }));
  expect(response.status).toBe(200);
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).photoPath).toBe("/uploads/nueva.jpg");
  error.mockRestore();
});

it("marca o completa el costo pendiente al editar una pieza disponible", async () => {
  expect((await edit({ cost: "", costPending: "on" })).status).toBe(200);
  expect(await db.product.findUniqueOrThrow({ where: { id: productId } })).toMatchObject({ costCents: 0, costPending: true });
  version = (await db.product.findUniqueOrThrow({ where: { id: productId } })).updatedAt.toISOString();
  expect((await edit({ cost: "" })).status).toBe(422);
  expect((await edit({ cost: "95.50" })).status).toBe(200);
  expect(await db.product.findUniqueOrThrow({ where: { id: productId } })).toMatchObject({ costCents: 9550, costPending: false });
});
