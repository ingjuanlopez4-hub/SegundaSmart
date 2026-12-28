import { afterEach, beforeEach, expect, it } from "vitest";
import { db } from "../db";
import { receiveMessage } from ".";
import { mentions } from "./capture";

let a: string, b: string, slug: string, channel: string;
const piece = (businessId: string, reference: string, extra: object = {}) => db.product.create({ data: { businessId, reference,
  name: "Chamarra negra", category: "Ropa", condition: "Buen estado", description: "Talla M", photoPath: "/f.jpg",
  costCents: 20000, priceCents: 35000, ...extra } });
beforeEach(async () => {
  slug = crypto.randomUUID();
  channel = slug;
  a = (await db.business.create({ data: { name: "A", slug, messagingChannels: { create: { provider: "simulado", externalId: channel } } } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
});
afterEach(() => db.business.deleteMany({ where: { id: { in: [a, b] } } }));
const receive = (body: string, extra: object = {}) => receiveMessage("simulado", { channelExternalId: channel, externalId: crypto.randomUUID(),
  externalUserId: "luz", phone: "+526620000000", name: "Luz", body, sentAt: new Date(), ...extra });
const opportunities = () => db.opportunity.findMany({ where: { businessId: a }, include: { customer: true, events: true }, orderBy: { createdAt: "asc" } });

it("reconoce referencias y enlaces solo de la tienda", () => {
  const id = "c" + "a".repeat(24);
  expect(mentions(`Hola pz-ab12cd34ef https://x.test/catalogo/mia/productos/${id}?f=1 /catalogo/otra/productos/${id}x`, "mia"))
    .toEqual({ ids: [id], references: ["PZ-AB12CD34EF"] });
  expect(mentions("pizza grande", "mia")).toEqual({ ids: [], references: [] });
});

it("captura una vez el cliente y una oportunidad por pieza, aunque el evento se repita a la vez", async () => {
  await piece(a, "PZ-AAAA1111");
  const { id } = await piece(a, "PZ-BBBB2222");
  const externalId = "m1";
  await Promise.all([1, 2, 3].map(() => receive("¿Sigue la PZ-AAAA1111?", { externalId })));
  await receive(`También https://tienda.test/catalogo/${slug}/productos/${id}`);
  await receive("PZ-AAAA1111 otra vez");
  const rows = await opportunities();
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ status: "Nueva", origin: "WhatsApp", amountCents: 35000, nextAction: "Responder consulta", customer: { name: "Luz" } });
  expect(rows.map(r => r.events.length)).toEqual([1, 1]);
  expect(await db.customer.count({ where: { businessId: a } })).toBe(1);
  expect((await db.conversation.findFirstOrThrow({ where: { businessId: a } })).customerId).toBe(rows[0].customerId);
  expect(await db.customerConsent.count({ where: { businessId: a } })).toBe(0);
});

it("no captura piezas ajenas, vendidas o apartadas, ni personas sin teléfono", async () => {
  await piece(b, "PZ-AJENA111");
  await piece(a, "PZ-VENDIDA1", { status: "SOLD" });
  await piece(a, "PZ-APARTADA", { reservation: { create: { holder: "Eva", paidCents: 0, version: crypto.randomUUID() } } });
  await receive("PZ-AJENA111 PZ-VENDIDA1 PZ-APARTADA");
  await piece(a, "PZ-LIBRE111");
  await receive("PZ-LIBRE111", { phone: null, externalUserId: "sin-telefono" });
  expect(await opportunities()).toEqual([]);
  expect(await db.customer.count({ where: { businessId: { in: [a, b] } } })).toBe(0);
  expect(await db.message.count({ where: { businessId: a } })).toBe(2);
});

it("retoma una consulta perdida y conserva la vigente y el nombre registrado", async () => {
  const { id: productId } = await piece(a, "PZ-AAAA1111");
  const { id: customerId } = await db.customer.create({ data: { businessId: a, name: "Luz María", phone: "+526620000000" } });
  await db.opportunity.create({ data: { businessId: a, customerId, productId, origin: "Mostrador", amountCents: 1, status: "Perdida", owner: "Ana", lossReason: "Caro" } });
  await receive("PZ-AAAA1111");
  expect(await opportunities()).toMatchObject([{ status: "Nueva", origin: "Mostrador", lossReason: null, customer: { name: "Luz María" } }]);
  await db.opportunity.updateMany({ where: { businessId: a }, data: { status: "En negociación" } });
  await receive("PZ-AAAA1111");
  expect(await opportunities()).toMatchObject([{ status: "En negociación" }]);
});
