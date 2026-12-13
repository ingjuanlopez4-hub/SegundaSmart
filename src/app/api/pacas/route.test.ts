import { afterAll, beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});
import { db } from "@/lib/db";
import { POST } from "./route";

let businessId: string, productId: string, baleId: string;
function post(input: object) {
  return POST(new Request("http://localhost/api/pacas", { method: "POST", body: JSON.stringify(input) }));
}
const create = { action: "create", name: "Mezclilla", quantity: "1", investment: "40" };
const assign = () => ({ action: "assign", productId, baleId, cost: 4000 });

beforeEach(async () => {
  const business = await db.business.create({ data: { name: "Tienda", slug: crypto.randomUUID() } });
  businessId = business.id;
  auth.mockResolvedValue({ businessId });
  const product = await db.product.create({ data: {
    businessId, name: "Chamarra", reference: "PZ-024", category: "Ropa", condition: "Buen estado",
    costCents: 9000, priceCents: 35000, description: "Chamarra de mezclilla", photoPath: "/foto.jpg",
  } });
  productId = product.id;
  baleId = (await (await post(create)).json()).id;
});
afterAll(() => db.$disconnect());

it("exige sesión y rechaza cantidades, inversiones y nombres duplicados", async () => {
  expect((await post(create)).status).toBe(409);
  expect((await post({ ...create, quantity: "1.5" })).status).toBe(422);
  expect((await post({ ...create, investment: "0" })).status).toBe(422);
  auth.mockResolvedValue(null);
  expect((await post(create)).status).toBe(401);
});

it("protege el negocio, el costo asignado y la capacidad de la paca", async () => {
  auth.mockResolvedValueOnce({ businessId: "otro" });
  expect((await post(assign())).status).toBe(409);
  expect((await post({ ...assign(), cost: 1 })).status).toBe(409);
  expect((await post(assign())).status).toBe(201);
  expect((await post(assign())).status).toBe(409);
  expect(await db.product.findUnique({ where: { id: productId } })).toMatchObject({ costCents: 4000, priceCents: 35000 });
});

it("una pieza con costo pendiente toma el costo de la paca y deja de estar pendiente", async () => {
  await db.product.update({ where: { id: productId }, data: { costCents: 0, costPending: true } });
  expect((await post(assign())).status).toBe(201);
  expect(await db.product.findUnique({ where: { id: productId } })).toMatchObject({ costCents: 4000, costPending: false });
});

it("limita cobros y reembolsos al saldo, incluso en reintentos", async () => {
  await post(assign());
  const payment = { action: "movement", productId, id: crypto.randomUUID(), amount: "100", kind: "payment", balance: 0 };
  expect((await post(payment)).status).toBe(404);
  await db.sale.create({ data: { productId, businessId, amountCents: 32000 } });
  auth.mockResolvedValueOnce({ businessId: "otro" });
  expect((await post(payment)).status).toBe(404);
  expect((await post(payment)).status).toBe(201);
  expect((await post(payment)).status).toBe(409);
  const next = { ...payment, balance: 10000, id: crypto.randomUUID() };
  expect((await post({ ...next, amount: "221" })).status).toBe(422);
  expect((await post({ ...next, kind: "refund", amount: "101" })).status).toBe(422);
  expect((await post({ ...next, kind: "refund" })).status).toBe(201);
  expect((await post(payment)).status).toBe(409);
  expect(await db.baleMovement.count({ where: { productId } })).toBe(2);
});
