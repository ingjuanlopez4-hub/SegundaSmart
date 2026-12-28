import { afterEach, beforeEach, expect, it } from "vitest";
import { db } from "../db";
import { recordContact } from "../crm";
import { getDeals, summarize } from "../results";
import { registerSale } from "../sales";
import { getPublicProduct } from "../public-products";
import { receiveMessage, sendReply, serviceWindowMs } from ".";
import type { SendResult } from "./adapter";
import { getAssistance, registerInquiry } from "./assistant";
import { countWaiting } from "./inbox";
import { cancelScheduled, dispatchScheduled, scheduleFollowUp } from "./scheduled";
import { simulatedAdapter } from "./simulated";

const hour = 3_600_000;
let a: string, b: string, slug: string, productId: string, conversationId: string;
const key = () => crypto.randomUUID();
const ana = () => ({ id: "ana", businessId: a, name: "Ana" });
const jacket = (businessId: string, reference: string) => db.product.create({ data: { businessId, reference, name: "Chamarra negra", category: "Ropa",
  condition: "Buen estado", description: "Talla M", photoPath: "/f.jpg", costCents: 20000, priceCents: 35000 } });
const receive = (body: string, extra: object = {}) => receiveMessage("simulado", { channelExternalId: slug, externalId: key(), externalUserId: "luz",
  phone: "+526620000000", name: "Luz", body, sentAt: new Date(), ...extra });

beforeEach(async () => {
  slug = key();
  a = (await db.business.create({ data: { name: "A", slug, messagingChannels: { create: { provider: "simulado", externalId: slug, sendingEnabled: true } } } })).id;
  b = (await db.business.create({ data: { name: "B", slug: key() } })).id;
  productId = (await jacket(a, "PZ-AAAA1111")).id;
  await jacket(b, "PZ-BBBB2222");
  await receive("¿Todavía tienes la chamarra negra?");
  conversationId = (await db.conversation.findFirstOrThrow({ where: { businessId: a } })).id;
});
afterEach(async () => {
  const where = { businessId: { in: [a, b] } };
  await db.opportunity.deleteMany({ where });
  await db.sale.deleteMany({ where });
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});
const inquire = () => registerInquiry(ana(), { conversationId, productId, requestKey: key() });
const consent = async (granted: boolean, previousId: number | null = null) => {
  const { id: customerId } = await db.customer.findFirstOrThrow({ where: { businessId: a } });
  await recordContact(ana(), { action: "consent", businessId: a, requestKey: key(), customerId, purpose: "Seguimiento", granted, source: "WhatsApp", previousId });
  return (await db.customerConsent.findFirstOrThrow({ where: { businessId: a }, orderBy: { id: "desc" } })).id;
};
/** Consulta registrada, con permiso y un seguimiento que ya venció. */
async function overdue() {
  const opportunityId = await inquire();
  const consentId = await consent(true);
  const task = await scheduleFollowUp(ana(), { conversationId, opportunityId, requestKey: key(), hours: 4, body: "¿Te sigue interesando?" });
  return { opportunityId, consentId, id: task.id, now: task.dueAt.getTime() };
}
const task = (id: string) => db.scheduledMessage.findUniqueOrThrow({ where: { id } });

it("recorre consulta, borrador, seguimiento único, venta y resultado sin tocar la otra tienda", async () => {
  const assistance = await getAssistance(a, conversationId);
  expect(assistance).toMatchObject({ opportunities: [], canRegister: true, draft: { handoff: null, pieces: [{ id: productId, priceCents: 35000 }] } });
  expect(assistance!.pieces.map(p => p.id)).toEqual([productId]);
  expect(JSON.stringify(assistance)).not.toMatch(/cost|20000/i);
  expect(await getAssistance(b, conversationId)).toBeNull();
  await inquire();
  expect(await countWaiting(a)).toBe(1);

  const adapter = simulatedAdapter();
  const { text, pieces } = assistance!.draft!;
  expect((await sendReply(ana(), { conversationId, requestKey: key(), body: text!, draft: { pieces } }, () => adapter)).status).toBe("aceptado");
  expect(await db.intervention.findMany({ where: { businessId: a } })).toMatchObject([{ origin: "borrador" }]);
  expect(await db.opportunity.findFirst({ where: { businessId: a } })).toMatchObject({ status: "Contactada", nextAction: null });
  expect(await countWaiting(a)).toBe(0);
  expect((await getAssistance(a, conversationId))?.draft).toBeNull();

  const { id, opportunityId, now } = await overdue();
  expect((await dispatchScheduled({ now: now - 1, adapterFor: () => adapter })).enviados).toBe(0);
  const runs = await Promise.all([1, 2].map(() => dispatchScheduled({ now, adapterFor: () => adapter })));
  await dispatchScheduled({ now: now + hour, adapterFor: () => adapter });
  expect(adapter.sent).toHaveLength(2);
  expect(runs.reduce((sum, run) => sum + run.enviados, 0)).toBeLessThanOrEqual(1);
  expect((await task(id)).status).toBe("enviado");
  expect(await db.intervention.count({ where: { businessId: a, origin: "seguimiento", opportunityId } })).toBe(1);

  const sale = await registerSale(db, { businessId: a, productId, amountCents: 35000, method: "Efectivo" });
  await expect(registerSale(db, { businessId: a, productId, amountCents: 35000 })).rejects.toThrow("ya fue vendido");
  expect(await getPublicProduct(db, slug, productId)).toBeNull();
  const range = { start: sale.soldAt.getTime() - hour, end: sale.soldAt.getTime() + hour };
  expect(summarize(await getDeals(a, range)).assisted.count).toBe(0);
  await recordContact(ana(), { action: "link", businessId: a, requestKey: key(), id: opportunityId, saleId: sale.id });
  expect(summarize(await getDeals(a, range))).toMatchObject({ gross: 15000, assisted: { count: 1, total: 35000, margin: 15000 } });
  expect(await getDeals(b, range)).toEqual([]);
  expect(await db.product.count({ where: { businessId: b, status: "AVAILABLE" } })).toBe(1);

  // Fuera de plazo, sin entregar o con reembolso deja de contar.
  await db.message.updateMany({ where: { businessId: a, direction: "saliente" }, data: { sentAt: new Date(sale.soldAt.getTime() - 8 * 24 * hour) } });
  expect(summarize(await getDeals(a, range, 7)).assisted.count).toBe(0);
  expect(summarize(await getDeals(a, range, 9)).assisted.count).toBe(1);
  await db.saleMovement.create({ data: { id: key(), saleId: sale.id, amountCents: -35000 } });
  expect(summarize(await getDeals(a, range, 9))).toMatchObject({ refunded: 35000, assisted: { count: 0 } });
});

it("no atribuye mensajes rechazados ni con entrega fallida", async () => {
  const opportunityId = await inquire();
  const reply = (respond?: () => SendResult) => sendReply(ana(), { conversationId, requestKey: key(), body: "Sí" }, () => simulatedAdapter(respond));
  await reply(() => ({ status: "rechazado" }));
  expect((await db.opportunity.findUniqueOrThrow({ where: { id: opportunityId } })).status).toBe("Nueva");
  const sent = await reply();
  await db.deliveryStatus.create({ data: { businessId: a, channelId: sent.channelId, externalId: sent.externalId!, status: "fallido", occurredAt: new Date() } });
  const sale = await registerSale(db, { businessId: a, productId, amountCents: 35000 });
  await recordContact(ana(), { action: "link", businessId: a, requestKey: key(), id: opportunityId, saleId: sale.id });
  const range = { start: 0, end: Date.now() + hour };
  expect((await getDeals(a, range))[0].assistedAt).toBeNull();
  await db.deliveryStatus.updateMany({ where: { businessId: a }, data: { status: "entregado" } });
  expect((await getDeals(a, range))[0].assistedAt).toBe(sent.sentAt.getTime());
});

it("rechaza un borrador si la pieza se vendió, cambió de precio o es ajena", async () => {
  const adapter = simulatedAdapter();
  const { id: foreign } = await db.product.findFirstOrThrow({ where: { businessId: b } });
  const send = (id: string, priceCents = 35000) => sendReply(ana(), { conversationId, requestKey: key(), body: "Sí", draft: { pieces: [{ id, priceCents }] } }, () => adapter);
  await expect(send(foreign)).rejects.toThrow("cambió de precio");
  await expect(send(productId, 34000)).rejects.toThrow("cambió de precio");
  await registerSale(db, { businessId: a, productId, amountCents: 35000 });
  await expect(send(productId)).rejects.toThrow("ya no está disponible");
  expect(adapter.sent).toEqual([]);
});

it("cancela antes de enviar si contesta, cambia el precio o la tienda ya escribió", async () => {
  const adapter = simulatedAdapter();
  const cases: [() => Promise<unknown>, string][] = [
    [() => receive("Lo pienso"), "ya contestó"],
    [() => db.product.update({ where: { id: productId }, data: { priceCents: 30000 } }), "precio"],
    [() => sendReply(ana(), { conversationId, requestKey: key(), body: "Aquí sigue" }, () => simulatedAdapter()), "ya escribió"],
  ];
  let consentId: number | null = null;
  const opportunityId = await inquire();
  consentId = await consent(true, consentId);
  for (const [change, reason] of cases) {
    const { id, dueAt } = await scheduleFollowUp(ana(), { conversationId, opportunityId, requestKey: key(), hours: 4, body: "¿Te interesa?" });
    await new Promise(resolve => setTimeout(resolve, 5));
    await change();
    await dispatchScheduled({ now: dueAt.getTime(), adapterFor: () => adapter });
    expect(await task(id)).toMatchObject({ status: "cancelado", reason: expect.stringContaining(reason) });
  }
  expect(adapter.sent).toEqual([]);
});

it("la baja, la venta y el cierre dejan cero envíos", async () => {
  const adapter = simulatedAdapter();
  const { id, now, consentId } = await overdue();
  await consent(false, consentId);
  expect((await task(id)).status).toBe("cancelado");
  await consent(true, consentId + 1);
  const { id: opportunityId } = await db.opportunity.findFirstOrThrow({ where: { businessId: a } });
  const schedule = () => scheduleFollowUp(ana(), { conversationId, opportunityId, requestKey: key(), hours: 4, body: "¿Te interesa?" });
  const lost = await schedule();
  await db.opportunity.update({ where: { id: opportunityId }, data: { status: "Perdida" } });
  await dispatchScheduled({ now, adapterFor: () => adapter });
  await dispatchScheduled({ now: lost.dueAt.getTime(), adapterFor: () => adapter });
  expect(await task(lost.id)).toMatchObject({ status: "cancelado", reason: expect.stringContaining("cerrada") });
  await db.opportunity.update({ where: { id: opportunityId }, data: { status: "Contactada" } });
  const sold = await schedule();
  await registerSale(db, { businessId: a, productId, amountCents: 35000 });
  expect(await task(sold.id)).toMatchObject({ status: "cancelado", reason: expect.stringContaining("vendió") });
  await dispatchScheduled({ now: sold.dueAt.getTime(), adapterFor: () => adapter });
  expect(adapter.sent).toEqual([]);
});

it("programa solo con permiso, dentro de 24 horas, una vez y en la propia tienda", async () => {
  const opportunityId = await inquire();
  const input = { conversationId, opportunityId, requestKey: key(), hours: 4, body: "¿Te interesa?" };
  await expect(scheduleFollowUp(ana(), input)).rejects.toThrow("permiso");
  await consent(true);
  await expect(scheduleFollowUp({ ...ana(), businessId: b }, input)).rejects.toThrow("no disponible");
  await expect(scheduleFollowUp(ana(), { ...input, hours: 24 })).rejects.toThrow("24 horas");
  const [one, two] = await Promise.all([scheduleFollowUp(ana(), input), scheduleFollowUp(ana(), input)]);
  expect(one.id).toBe(two.id);
  await expect(scheduleFollowUp(ana(), { ...input, body: "Otro" })).rejects.toThrow("otros datos");
  await expect(scheduleFollowUp(ana(), { ...input, requestKey: key() })).rejects.toThrow("Ya hay");
  await expect(cancelScheduled(b, one.id)).rejects.toThrow();
  await cancelScheduled(a, one.id);
  await cancelScheduled(a, one.id);
  expect((await task(one.id)).status).toBe("cancelado");
});

it("deja visible un resultado incierto o rechazado y no lo reenvía", async () => {
  const uncertain = await overdue();
  const adapter = simulatedAdapter(() => { throw new Error("tiempo agotado"); });
  await dispatchScheduled({ now: uncertain.now, adapterFor: () => adapter });
  await dispatchScheduled({ now: uncertain.now, adapterFor: () => adapter });
  expect((await task(uncertain.id)).status).toBe("incierto");
  await expect(cancelScheduled(a, uncertain.id)).rejects.toThrow("ya no se puede");
  expect(adapter.sent).toHaveLength(1);
  const { opportunityId } = uncertain;
  const next = await scheduleFollowUp(ana(), { conversationId, opportunityId, requestKey: key(), hours: 4, body: "¿Te interesa?" });
  await dispatchScheduled({ now: next.dueAt.getTime(), adapterFor: () => simulatedAdapter(() => ({ status: "rechazado", reason: "Límite del canal" })) });
  expect(await task(next.id)).toMatchObject({ status: "fallido", reason: "Límite del canal" });
});

it("pausa con los envíos apagados y caduca con la ventana", async () => {
  const { id, now } = await overdue();
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: false } });
  const adapter = simulatedAdapter();
  await dispatchScheduled({ now, adapterFor: () => adapter });
  expect((await task(id)).status).toBe("programado");
  await dispatchScheduled({ now: Date.now() + serviceWindowMs + hour, adapterFor: () => adapter });
  expect(await task(id)).toMatchObject({ status: "cancelado", reason: expect.stringContaining("24 horas") });
  expect(adapter.sent).toEqual([]);
});

it("registra el interés una vez y rechaza piezas ajenas o vendidas", async () => {
  const { id: foreign } = await db.product.findFirstOrThrow({ where: { businessId: b } });
  await expect(registerInquiry(ana(), { conversationId, productId: foreign, requestKey: key() })).rejects.toThrow("ya no está disponible");
  await expect(registerInquiry({ ...ana(), businessId: b }, { conversationId, productId: foreign, requestKey: key() })).rejects.toThrow("Conversación");
  const ids = await Promise.all([inquire(), inquire()]);
  expect(ids[0]).toBe(ids[1]);
  expect(await db.contactEvent.count({ where: { businessId: a } })).toBe(1);
  await registerSale(db, { businessId: a, productId, amountCents: 35000 });
  await expect(inquire()).rejects.toThrow("ya no está disponible");
});
