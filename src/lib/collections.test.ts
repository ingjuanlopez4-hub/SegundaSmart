import { afterEach, beforeEach, expect, it } from "vitest";
import { toCollect, wanted } from "./collections";
import { db } from "./db";

let a: string, b: string;
const day = 86_400_000, now = Date.now();
const piece = (businessId: string, name: string, priceCents: number, extra: object = {}) => db.product.create({ data: { businessId, name, priceCents, reference: "PZ-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
  category: "Bolsas", condition: "Buen estado", description: "x", photoPath: "/x.jpg", costCents: 1, ...extra } });
const reserve = (businessId: string, name: string, days: number) => piece(businessId, name, 35000, { reservation: { create: { holder: "Titular " + name, paidCents: 10000, version: crypto.randomUUID() } },
  entries: { create: [{ id: crypto.randomUUID(), action: "open", amountCents: 5000, method: "Efectivo", createdAt: new Date(now - 30 * day) }, { id: crypto.randomUUID(), action: "pay", amountCents: 5000, method: "Efectivo", createdAt: new Date(now - days * day) }] } });
async function customer(businessId: string, name: string, promotions: boolean | null, maxCents: number | null = null, listed = true) {
  const { id } = await db.customer.create({ data: { businessId, name, phone: "+52662" + String(Math.random()).slice(2, 9) } });
  await db.customerInterest.create({ data: { businessId, customerId: id, category: "Bolsas", categoryKey: "bolsas", maxCents, owner: "Ana" } });
  if (promotions !== null) await db.customerConsent.create({ data: { businessId, customerId: id, purpose: "Promociones", granted: promotions, source: "Mostrador", actorId: "x", owner: "Ana", requestKey: crypto.randomUUID() } });
  if (listed) {
    const old = await piece(businessId, "Anterior", 100, { status: "SOLD" });
    await db.opportunity.create({ data: { businessId, customerId: id, productId: old.id, origin: "Mostrador", amountCents: 100, status: "Perdida", owner: "Ana" } });
  }
  return id;
}

beforeEach(async () => {
  a = (await db.business.create({ data: { name: "A", slug: crypto.randomUUID() } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
});
afterEach(async () => {
  await db.opportunity.deleteMany({ where: { businessId: { in: [a, b] } } });
  await db.sale.deleteMany({ where: { businessId: { in: [a, b] } } });
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

it("suma saldos propios y ordena apartados por tiempo desde el último abono", async () => {
  await reserve(a, "reciente", 2); await reserve(a, "atrasada", 12); await reserve(b, "ajena", 40);
  const sold = await piece(a, "fiada", 20000, { status: "SOLD" });
  await db.sale.create({ data: { businessId: a, productId: sold.id, amountCents: 20000 } });
  const result = await toCollect(a, 1, now);
  expect(result.reservations).toMatchObject({ count: 2, total: 50000, rows: [{ name: "atrasada", days: 12, due: 25000 }] });
  expect(result.reservations.rows).toHaveLength(1);
  expect(result.sales).toEqual({ count: 1, total: 20000 });
  expect(await toCollect(b, 3, now)).toMatchObject({ reservations: { count: 1 }, sales: { count: 0, total: 0 } });
});

it("solo sugiere avisar a quien lo aceptó, con piezas disponibles, dentro del presupuesto y sin contactar", async () => {
  const cheap = await piece(a, "Económica", 15000), costly = await piece(a, "Cara", 90000);
  await piece(a, "Vendida", 100, { status: "SOLD" }); await reserve(a, "Apartada", 1); await piece(b, "Ajena", 100);
  const luz = await customer(a, "Luz", true, 20000);
  await customer(a, "Sin permiso", null); await customer(a, "Baja", false); await customer(b, "Eva", true);
  await customer(a, "Sin ficha", true, null, false);
  const any = await customer(a, "Abierta", true);
  expect(await wanted(a, 5)).toMatchObject({ total: 2, rows: [{ customer: { id: any }, more: 1 }, { customer: { id: luz }, piece: { id: cheap.id }, more: 0 }] });
  await db.opportunity.create({ data: { businessId: a, customerId: luz, productId: cheap.id, origin: "Mostrador", amountCents: 15000, status: "Contactada", owner: "Ana" } });
  await db.product.update({ where: { id: costly.id }, data: { status: "SOLD" } });
  expect(await wanted(a, 5)).toMatchObject({ total: 1, rows: [{ customer: { id: any }, piece: { id: cheap.id }, more: 0 }] });
});
