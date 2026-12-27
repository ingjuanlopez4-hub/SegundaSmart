import { getDeals, resultRange, summarize } from "@/lib/results";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { listOpportunities } from "@/lib/crm";
import { registerSale } from "@/lib/sales";
import { POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
const user = (businessId: string) => ({ businessId, id: businessId, name: "Responsable" });
let a: string, b: string, one: string, two: string, foreign: string;

beforeEach(async () => {
  async function shop() {
    const { id } = await db.business.create({ data: { name: "Bazar", slug: crypto.randomUUID() } });
    return id;
  }
  async function piece(businessId: string) {
    const { id } = await db.product.create({ data: { businessId, name: "Chamarra", reference: crypto.randomUUID(),
      condition: "Buen estado", category: "Ropa", description: "Negra talla M", photoPath: "/test.jpg",
      costCents: 20000, priceCents: 35025 } });
    return id;
  }
  a = await shop();
  b = await shop();
  one = await piece(a);
  two = await piece(a);
  foreign = await piece(b);
  auth.mockResolvedValue(user(a));
});
afterEach(async () => {
  const businessId = { in: [a,b] };
  await db.customer.deleteMany({ where: { businessId } });
  await db.sale.deleteMany({ where: { businessId } });
  await db.business.deleteMany({ where: { id: businessId } });
});
function send(data: object) {
  return POST(new Request("http://localhost/api/clientes", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ businessId: a, requestKey: crypto.randomUUID(), ...data }),
  }));
}
function create(extra: object = {}) {
  return send({ action: "create", productId: one, name: "Luz", phone: "6620000000", origin: "Mostrador", note: "Confirmar talla", ...extra });
}

it("reintenta sin duplicar, agrupa por teléfono y conserva dos intereses", async () => {
  const requestKey = crypto.randomUUID();
  const results = await Promise.all([create({ requestKey }), create({ requestKey })]);
  expect(results.map(r => r.status)).toEqual([200,200]);
  expect((await create({ requestKey, note: "Otro mensaje" })).status).toBe(409);
  expect((await create({ phone: "+52 (662) 000-0000" })).status).toBe(200);
  expect((await create({ name: "Ana" })).status).toBe(409);
  await create({ productId: two });
  const rows = await listOpportunities(a);
  expect(rows).toHaveLength(2);
  expect(rows[0].customerId).toBe(rows[1].customerId);
  expect(rows.find(row => row.productId === one)?.events).toHaveLength(2);
  expect(rows[0].amountCents).toBe(35025);
});

it("rechaza cambios de negocio, datos inventados y operaciones sin sesión", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await create()).status).toBe(401);
  expect((await create({ businessId: b })).status).toBe(403);
  expect((await create({ amountCents: 100 })).status).toBe(422);
  expect((await create({ phone: "123" })).status).toBe(422);
  expect((await create({ productId: foreign })).status).toBe(409);
  expect(await listOpportunities(a)).toEqual([]);
  const { id } = await (await create()).json();
  auth.mockResolvedValue(user(b));
  expect(await listOpportunities(b)).toEqual([]);
  expect((await send({ businessId: b, action: "update", id, status: "Perdida", note: "Precio", version: new Date().toISOString() })).status).toBe(409);
  expect((await create({ businessId: b, productId: foreign, name: "Ana" })).status).toBe(200);
  expect((await listOpportunities(b))[0].customer.name).toBe("Ana");
  expect((await listOpportunities(a))[0].customer.name).toBe("Luz");
});

it("bloquea la captura en apartados y conserva el motivo de pérdida", async () => {
  await db.reservation.create({ data: { productId: two, holder: "Ana", paidCents: 100, version: crypto.randomUUID() } });
  expect((await create({ productId: two })).status).toBe(409);
  await create();
  const [row] = await listOpportunities(a);
  const change = { action: "update", id: row.id, status: "Perdida", note: "Otra talla" };
  expect((await send({ ...change, version: new Date(0).toISOString() })).status).toBe(409);
  expect((await send({ ...change, version: row.updatedAt.toISOString() })).status).toBe(200);
  expect((await create()).status).toBe(409);
  expect((await listOpportunities(a))[0]).toMatchObject({ nextAction: null, lossReason: "Otra talla" });
});

it("vincula una venta verificada una sola vez y mantiene abierta la otra pieza", async () => {
  const { id } = await (await create()).json();
  const other = await (await create({ name: "Ana", phone: "6620000001" })).json();
  await create({ productId: two });
  const sale = await registerSale(db, { businessId: a, productId: one, amountCents: 35000 });
  expect((await create()).status).toBe(409);
  expect((await send({ action: "link", id, saleId: two })).status).toBe(409);
  expect((await send({ action: "link", id, saleId: sale.id })).status).toBe(200);
  expect((await send({ action: "link", id: other.id, saleId: sale.id })).status).toBe(409);
  const rows = await listOpportunities(a);
  expect(rows.filter(row => row.status === "Ganada")).toHaveLength(1);
  expect(rows.find(row => row.productId === two)?.status).toBe("Nueva");
  const period = resultRange({})!;
  expect(summarize(await getDeals(a, period))).toEqual({ total: 35000, linked: 35000, gross: 15000, pending: 0 });
  expect(await getDeals(b, period)).toEqual([]);
  expect(await db.sale.count({ where: { businessId: a } })).toBe(1);
});
