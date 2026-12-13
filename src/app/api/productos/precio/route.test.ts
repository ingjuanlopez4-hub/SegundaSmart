import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { PATCH } from "./route";
import { db } from "@/lib/db";
import { getPublicProduct } from "@/lib/public-products";

const session = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: session }));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});

let productId: string, slug: string;
const createdAt = new Date("2026-01-01");
beforeEach(async () => {
  slug = crypto.randomUUID();
  const { id: businessId } = await db.business.create({ data: { slug, name: "Prueba" } });
  session.mockResolvedValue({ businessId });
  const product = await db.product.create({ data: {
    businessId, createdAt, reference: "PZ-024", name: "Chamarra", category: "Ropa",
    condition: "Buen estado", description: "Mezclilla", photoPath: "/demo/chamarra.webp",
    costCents: 15000, priceCents: 35000,
  } });
  productId = product.id;
});
afterAll(() => db.$disconnect());

function change(price: unknown = "320") {
  return PATCH(new Request("http://localhost/api/productos/precio", { method: "PATCH",
    body: JSON.stringify({ productId, previous: 35000, cost: 15000, price }),
  }));
}

it("actualiza el catálogo sin cambiar alta ni costo y solo acepta un cambio concurrente", async () => {
  const results = await Promise.all([change(), change("300")]);
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  const priceCents = results[0].ok ? 32000 : 30000;
  expect(await getPublicProduct(db, slug, productId)).toMatchObject({ priceCents });
  expect(await db.product.findUnique({ where: { id: productId } })).toMatchObject({ createdAt, costCents: 15000, priceCents });
  expect(await db.sale.count({ where: { productId } })).toBe(0);
});

it("impide cambios sin sesión, en otra tienda, en apartados y en piezas vendidas", async () => {
  session.mockResolvedValueOnce(null).mockResolvedValueOnce({ businessId: "ajeno" });
  expect((await change()).status).toBe(401);
  expect((await change()).status).toBe(409);
  await db.reservation.create({ data: { productId, holder: "Cliente", paidCents: 10000, version: "1" } });
  expect((await change()).status).toBe(409);
  await db.reservation.delete({ where: { productId } });
  await db.product.update({ where: { id: productId }, data: { status: "SOLD" } });
  expect((await change()).status).toBe(409);
  expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).priceCents).toBe(35000);
});

it.each(["0", "350", "-1", "1000001", "10.123", "a", 10])("rechaza precio inválido o idéntico %s", async value => {
  expect((await change(value)).status).toBe(422);
});
