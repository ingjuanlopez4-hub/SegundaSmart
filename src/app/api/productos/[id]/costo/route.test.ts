import { afterAll, beforeEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});
import { db } from "@/lib/db";
import { PATCH } from "./route";

let businessId: string, productId: string;
const piece = (data: object = {}) => db.product.create({ data: {
  businessId, reference: crypto.randomUUID().slice(0, 8), name: "Chamarra", category: "Ropa", condition: "Buen estado",
  description: "Mezclilla azul", photoPath: "/uploads/a.jpg", costCents: 0, costPending: true, priceCents: 35000, ...data,
} });
function complete(body: unknown, id = productId) {
  return PATCH(new Request(`http://localhost/api/productos/${id}/costo`, { method: "PATCH", body: typeof body === "string" ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
}
beforeEach(async () => {
  ({ id: businessId } = await db.business.create({ data: { slug: crypto.randomUUID(), name: "Prueba" } }));
  auth.mockResolvedValue({ businessId });
  productId = (await piece({ status: "SOLD" })).id;
  await db.sale.create({ data: { businessId, productId, amountCents: 32000 } });
});
afterAll(() => db.$disconnect());

it("completa el costo de una pieza vendida y la ganancia deja de estar pendiente", async () => {
  const response = await complete({ cost: "150" });
  expect(response.status).toBe(200);
  expect(await db.product.findUniqueOrThrow({ where: { id: productId } })).toMatchObject({ costCents: 15000, costPending: false, status: "SOLD" });
  // Un segundo intento no sobrescribe el costo ya registrado.
  expect((await complete({ cost: "999" })).status).toBe(409);
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).costCents).toBe(15000);
});

it("valida sesión, negocio, importe y formato", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await complete({ cost: "10" })).status).toBe(401);
  auth.mockResolvedValueOnce({ businessId: "otro-negocio" });
  expect((await complete({ cost: "10" })).status).toBe(404);
  expect((await complete({ cost: "10" }, "no-es-cuid")).status).toBe(404);
  for (const body of [{ cost: "" }, { cost: "-5" }, { cost: "1.234" }, { cost: "10", costPending: false }]) expect((await complete(body)).status).toBe(422);
  expect((await complete("{")).status).toBe(400);
  expect(await db.product.findUniqueOrThrow({ where: { id: productId } })).toMatchObject({ costCents: 0, costPending: true });
});

it("no toca piezas con costo conocido ni piezas de paca", async () => {
  const known = await piece({ costCents: 5000, costPending: false });
  expect((await complete({ cost: "10" }, known.id)).status).toBe(409);
  const bale = await db.bale.create({ data: { businessId, name: "Paca", quantity: 1, investment: 1000 } });
  const lotPiece = await piece();
  await db.baleItem.create({ data: { productId: lotPiece.id, baleId: bale.id, position: 0 } });
  expect((await complete({ cost: "10" }, lotPiece.id)).status).toBe(409);
  expect(await db.product.findUniqueOrThrow({ where: { id: known.id } })).toMatchObject({ costCents: 5000 });
});
