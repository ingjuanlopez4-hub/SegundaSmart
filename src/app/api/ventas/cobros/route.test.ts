import { afterAll, beforeEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});
import { db } from "@/lib/db";
import { POST } from "./route";

let businessId: string, productId: string;
function post(overrides: object = {}) {
  return POST(new Request("https://example.org/api/ventas/cobros", { method: "POST", body: JSON.stringify({
    action: "movement", productId, kind: "payment", amount: "100", balance: 0, id: crypto.randomUUID(), method: "Efectivo", ...overrides,
  }) }));
}
beforeEach(async () => {
  const shop = await db.business.create({ data: { name: "Prueba", slug: crypto.randomUUID() } });
  businessId = shop.id;
  auth.mockResolvedValue({ businessId });
  const item = await db.product.create({ data: { businessId, status: "SOLD", category: "Ropa", reference: "024",
    name: "Chamarra", condition: "Buen estado", photoPath: "/test.jpg", description: "Ropa", priceCents: 35000, costCents: 15000 } });
  productId = item.id;
  await db.sale.create({ data: { businessId, productId, amountCents: 32000 } });
});
afterAll(() => db.$disconnect());

it("rechaza sesiones inválidas, otras tiendas y ventas de paca", async () => {
  auth.mockResolvedValueOnce(null).mockResolvedValueOnce({ businessId: "otra" });
  expect((await post()).status).toBe(401);
  expect((await post()).status).toBe(404);
  const bale = await db.bale.create({ data: { businessId, quantity: 1, investment: 15000, name: "Uno" } });
  await db.baleItem.create({ data: { productId, baleId: bale.id, position: 0 } });
  expect((await post()).status).toBe(404);
});

it("valida el saldo y evita duplicar un cobro tras un reembolso", async () => {
  const id = crypto.randomUUID();
  expect((await post({ amount: "-1" })).status).toBe(422);
  expect((await post({ amount: "321" })).status).toBe(422);
  expect((await post({ id })).status).toBe(201);
  expect((await post()).status).toBe(409);
  expect((await post({ kind: "refund", balance: 10000, amount: "101" })).status).toBe(422);
  expect((await post({ kind: "refund", balance: 10000 })).status).toBe(201);
  expect((await post({ id })).status).toBe(409);
  expect(await db.saleMovement.count({ where: { sale: { productId } } })).toBe(2);
});

it("exige y guarda el medio de cada cobro o reembolso sin registrar nada inválido", async () => {
  expect((await post({ method: undefined })).status).toBe(422);
  expect((await post({ method: "Tarjeta" })).status).toBe(422);
  expect((await post({ method: "" })).status).toBe(422);
  expect(await db.saleMovement.count({ where: { sale: { productId } } })).toBe(0);
  expect((await post({ method: "Transferencia" })).status).toBe(201);
  expect((await post({ kind: "refund", balance: 10000, amount: "40" })).status).toBe(201);
  const rows = await db.saleMovement.findMany({ where: { sale: { productId } }, select: { amountCents: true, method: true }, orderBy: { amountCents: "desc" } });
  expect(rows).toEqual([{ amountCents: 10000, method: "Transferencia" }, { amountCents: -4000, method: "Efectivo" }]);
});
