import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { messagingAdapter, receiveMessage, sendReply, serviceWindowMs } from ".";
import { simulatedAdapter } from "./simulated";
import type { InboundMessage, SendResult } from "./adapter";

let a: string, b: string, channelA: string, channelB: string;
beforeEach(async () => {
  const shop = async () => {
    const externalId = crypto.randomUUID();
    const { id } = await db.business.create({ data: { name: "Bazar", slug: externalId,
      messagingChannels: { create: { provider: "simulado", externalId } } } });
    return [id, externalId];
  };
  [a, channelA] = await shop();
  [b, channelB] = await shop();
});
afterEach(() => db.business.deleteMany({ where: { id: { in: [a, b] } } }));

const event = (extra: Partial<InboundMessage> = {}): InboundMessage => ({ channelExternalId: channelA, externalId: "m1",
  externalUserId: "persona-1", phone: "+526620000000", name: "Luz", body: "¿Todavía tienes la chamarra negra?", sentAt: new Date(), ...extra });
const receive = (extra?: Partial<InboundMessage>) => receiveMessage("simulado", event(extra));
const only = (businessId: string) => db.conversation.findFirstOrThrow({ where: { businessId }, include: { messages: { orderBy: { sentAt: "asc" } } } });
const enable = () => db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: true } });
const staff = () => ({ id: "ana", businessId: a });

it("el mismo evento tres veces, seguido o simultáneo, deja un mensaje", async () => {
  const { messages: [message] } = simulatedAdapter().parse({ messages: [{ ...event(), sentAt: new Date().toISOString() }] });
  const results = await Promise.all([1, 2, 3].map(() => receiveMessage("simulado", message)));
  expect(results.sort()).toEqual(["duplicado", "duplicado", "guardado"]);
  expect(await receive({ body: "Otro texto" })).toBe("duplicado");
  expect((await only(a)).messages).toMatchObject([{ body: event().body, status: "recibido", direction: "entrante" }]);
  expect(await db.conversation.count({ where: { businessId: a } })).toBe(1);
  expect(await db.customer.count({ where: { businessId: a } })).toBe(0);
});

it("separa tiendas con el mismo mensaje, persona y teléfono y enlaza solo al cliente propio", async () => {
  const { id: customerId } = await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000" } });
  expect(await receive()).toBe("guardado");
  expect(await receive({ channelExternalId: channelB })).toBe("guardado");
  expect(await receive({ channelExternalId: "inventado" })).toBe("canal desconocido");
  expect(await receiveMessage("whatsapp", event())).toBe("canal desconocido");
  expect((await only(a)).customerId).toBe(customerId);
  const foreign = await only(b);
  expect(foreign.customerId).toBeNull();
  expect(await db.customerConsent.count({ where: { businessId: a } })).toBe(0);
  await enable();
  await expect(sendReply(staff(), { conversationId: foreign.id, requestKey: crypto.randomUUID(), body: "Hola" })).rejects.toThrow("no disponible");
});

it("admite personas sin teléfono, contenido que no es texto y eventos en desorden", async () => {
  const now = Date.now();
  await receive({ externalId: "nuevo", name: "Luz M.", phone: null, body: null, sentAt: new Date(now) });
  await receive({ externalId: "viejo", name: "Anterior", sentAt: new Date(now - 60_000) });
  const conversation = await only(a);
  expect(conversation).toMatchObject({ name: "Luz M.", phone: null, lastInboundAt: new Date(now) });
  expect(conversation.messages.map(m => m.externalId)).toEqual(["viejo", "nuevo"]);
  await receive({ externalId: "futuro", sentAt: new Date(now + 10 * serviceWindowMs) });
  expect((await only(a)).lastInboundAt!.getTime()).toBeLessThanOrEqual(Date.now());
});

it("mantiene los envíos apagados y respeta la ventana y la baja sin llamar al proveedor", async () => {
  await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000" } });
  await receive();
  const { id: conversationId, customerId } = await only(a);
  const adapter = simulatedAdapter();
  const reply = () => sendReply(staff(), { conversationId, requestKey: crypto.randomUUID(), body: "Sí, disponible" }, () => adapter);
  await expect(reply()).rejects.toThrow("desactivados");
  await enable();
  await db.conversation.update({ where: { id: conversationId }, data: { lastInboundAt: new Date(Date.now() - serviceWindowMs) } });
  await expect(reply()).rejects.toThrow("24 horas");
  await db.conversation.update({ where: { id: conversationId }, data: { lastInboundAt: new Date() } });
  await db.customerConsent.create({ data: { businessId: a, customerId: customerId!, purpose: "Seguimiento", granted: false,
    source: "WhatsApp", actorId: "ana", owner: "Ana", requestKey: crypto.randomUUID() } });
  await expect(reply()).rejects.toThrow("baja");
  expect(adapter.sent).toEqual([]);
  expect((await only(a)).messages).toHaveLength(1);
});

it("envía una vez por clave aunque se repita a la vez", async () => {
  await receive();
  await enable();
  const { id: conversationId } = await only(a);
  const adapter = simulatedAdapter();
  const input = { conversationId, requestKey: crypto.randomUUID(), body: "Sí, disponible" };
  const send = (extra: object = {}) => sendReply(staff(), { ...input, ...extra }, () => adapter);
  const results = await Promise.all([send(), send()]);
  expect(results[0].id).toBe(results[1].id);
  expect(await send()).toMatchObject({ status: "aceptado", externalId: "sim-" + input.requestKey, actorId: "ana" });
  await expect(send({ body: "Otro" })).rejects.toThrow("otros datos");
  await expect(send({ body: "  " })).rejects.toThrow();
  expect(adapter.sent).toHaveLength(1);
});

it.each<[string, () => SendResult]>([
  ["incierto", () => { throw new Error("tiempo agotado"); }],
  ["rechazado", () => ({ status: "rechazado" })],
])("conserva el resultado %s sin reenviar", async (status, respond) => {
  await receive();
  await enable();
  const { id: conversationId } = await only(a);
  const adapter = simulatedAdapter(respond);
  const input = { conversationId, requestKey: crypto.randomUUID(), body: "Hola" };
  for (let i = 0; i < 2; i += 1)
    expect(await sendReply(staff(), input, () => adapter)).toMatchObject({ status, externalId: null });
  expect(adapter.sent).toHaveLength(1);
});

it("cierra el proveedor real y el simulador en producción", () => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", " ");
  expect(() => messagingAdapter("whatsapp", "development")).toThrow("no está disponible");
  vi.unstubAllEnvs();
  expect(() => messagingAdapter("simulado", "production")).toThrow("no está disponible");
  expect(messagingAdapter("simulado", "test")).toBeDefined();
});

it("bloquea la respuesta si el nuevo teléfono pertenece a otra ficha de la tienda", async () => {
  const phone = "+12025550123";
  await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000" } });
  await db.customer.create({ data: { businessId: b, name: "Ana", phone } });
  await enable();
  await receive();
  await receive({ externalId: "nuevo", phone });
  const { id: conversationId } = await only(a);
  const adapter = simulatedAdapter();
  const reply = () => sendReply(staff(), { conversationId, requestKey: crypto.randomUUID(), body: "Hola" }, () => adapter);
  expect((await reply()).status).toBe("aceptado");
  const { id: customerId } = await db.customer.create({ data: { businessId: a, name: "Ana", phone } });
  await db.customerConsent.create({ data: { businessId: a, customerId, purpose: "Seguimiento",
    granted: false, source: "WhatsApp", actorId: "ana", owner: "Ana", requestKey: crypto.randomUUID() } });
  await expect(reply()).rejects.toThrow("otra ficha");
  expect(adapter.sent).toHaveLength(1);
  expect((await only(a)).messages).toHaveLength(3);
});
