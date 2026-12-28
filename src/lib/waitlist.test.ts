import { afterEach, beforeEach, expect, it } from "vitest";
import { db } from "./db";
import { getWaitlist } from "./waitlist";

let a: string, b: string;
beforeEach(async () => {
  [a, b] = await Promise.all(["A", "B"].map(async name => (await db.business.create({ data: { name, slug: crypto.randomUUID() } })).id));
});
afterEach(() => db.business.deleteMany({ where: { id: { in: [a, b] } } }));
const piece = (businessId: string, name: string, priceCents: number, extra: object = {}) => db.product.create({ data: { businessId, name, priceCents,
  reference: crypto.randomUUID(), category: "Bolsas", condition: "Buen estado", description: "", photoPath: "/f.jpg", costCents: 1, ...extra } });

it("avisa por presupuesto y categoría hasta que exista la consulta, sin cruzar tiendas", async () => {
  const { id: customerId } = await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000",
    interests: { create: { categoryKey: "bolsas", category: "Bolsas", maxCents: 30000, owner: "Ana" } } } });
  await piece(b, "Ajena", 100);
  await piece(a, "Cara", 30001);
  await piece(a, "Vendida", 100, { status: "SOLD" });
  await piece(a, "Apartada", 100, { reservation: { create: { holder: "Eva", paidCents: 0, version: crypto.randomUUID() } } });
  expect(await getWaitlist(db, a)).toEqual([]);
  const { id: productId } = await piece(a, "Bolsa café", 30000);
  expect(await getWaitlist(db, a)).toMatchObject([{ customerId, name: "Luz", piece: "Bolsa café", count: 1 }]);
  expect(await getWaitlist(db, b)).toEqual([]);
  await db.opportunity.create({ data: { businessId: a, customerId, productId, origin: "WhatsApp", amountCents: 1, status: "Perdida", owner: "Ana" } });
  expect(await getWaitlist(db, a)).toEqual([]);
});
