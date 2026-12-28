import sharp from "sharp";
import { simulatedAdapter } from "@/lib/messaging/simulated";
import { processEvents } from "@/lib/messaging/events";
import { GET } from "./[id]/foto/route";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { receiveMessage, sendReply } from "@/lib/messaging";
import { getConversation, inboxPageSize, listConversations } from "@/lib/messaging/inbox";
import { POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
let a: string, b: string, channel: string, conversationId: string;
const receive = (extra: object = {}) => receiveMessage("simulado", { channelExternalId: channel, externalId: crypto.randomUUID(),
  externalUserId: "persona", phone: "+526620000000", name: "Luz", body: "¿Sigue disponible?", sentAt: new Date(), ...extra });

beforeEach(async () => {
  channel = crypto.randomUUID();
  a = (await db.business.create({ data: { name: "A", slug: channel, messagingChannels: {
    create: { provider: "simulado", externalId: channel, sendingEnabled: true } } } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
  auth.mockResolvedValue({ id: "ana", businessId: a });
  await receive();
  conversationId = (await db.conversation.findFirstOrThrow({ where: { businessId: a } })).id;
});
afterEach(() => db.business.deleteMany({ where: { id: { in: [a, b] } } }));
const send = (extra: object = {}, type = "application/json") => POST(new Request("http://localhost/api/mensajes", { method: "POST",
  headers: { "Content-Type": type }, body: JSON.stringify({ businessId: a, conversationId, requestKey: crypto.randomUUID(), body: "Sí", ...extra }) }));

it("responde, repite sin duplicar y conserva el orden del historial", async () => {
  const requestKey = crypto.randomUUID();
  for (let i = 0; i < 2; i += 1) {
    const response = await send({ requestKey });
    expect([response.status, await response.json()]).toEqual([200, { status: "aceptado" }]);
  }
  expect((await send({ requestKey, body: "Otro" })).status).toBe(409);
  const conversation = await getConversation(a, conversationId);
  expect(conversation).toMatchObject({ blocked: null, older: false, customer: null });
  expect(conversation!.messages.map(m => m.body)).toEqual(["¿Sigue disponible?", "Sí"]);
  expect((await listConversations(a)).rows[0].messages).toMatchObject([{ direction: "saliente", status: "aceptado" }]);
});

it("rechaza sesión ausente, otra tienda, datos inválidos y no expone conversaciones ajenas", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await send()).status).toBe(401);
  expect((await send({}, "text/plain")).status).toBe(415);
  for (const wrong of [{ body: " " }, { body: "a".repeat(4001) }, { status: "aceptado" }]) expect((await send(wrong)).status).toBe(422);
  auth.mockResolvedValue({ id: "beto", businessId: b });
  expect((await send()).status).toBe(403);
  expect((await send({ businessId: b })).status).toBe(409);
  expect(await getConversation(b, conversationId)).toBeNull();
  expect((await listConversations(b)).rows).toEqual([]);
  expect(await db.message.count({ where: { businessId: a } })).toBe(1);
});

it("respeta la baja de quien se registró después de escribir", async () => {
  const customer = await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000" } });
  await db.customer.create({ data: { businessId: b, name: "Ajena", phone: "+526620000000" } });
  expect((await getConversation(a, conversationId))?.customer?.id).toBe(customer.id);
  await db.customerConsent.create({ data: { businessId: a, customerId: customer.id, purpose: "Seguimiento", granted: false,
    source: "WhatsApp", actorId: "ana", owner: "Ana", requestKey: crypto.randomUUID() } });
  const response = await send();
  expect([response.status, (await response.json()).error]).toEqual([409, "El cliente solicitó la baja de seguimiento."]);
  expect((await getConversation(a, conversationId))?.blocked).toContain("baja");
});

it("explica en pantalla los mismos bloqueos que aplica el envío", async () => {
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { provider: "whatsapp" } });
  expect((await getConversation(a, conversationId))?.blocked).toContain("no está disponible");
  expect((await send()).status).toBe(409);
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: false } });
  expect((await getConversation(a, conversationId))?.blocked).toContain("desactivados");
  await expect(sendReply({ id: "ana", businessId: a }, { conversationId, requestKey: crypto.randomUUID(), body: "Hola" })).rejects.toThrow("desactivados");
});

it("pagina las conversaciones por mensaje reciente sin repetirlas", async () => {
  for (let i = 0; i < inboxPageSize; i += 1)
    await receive({ externalUserId: "p" + i, phone: null, sentAt: new Date(Date.now() - (i + 1) * 60_000) });
  const [first, second] = [await listConversations(a, 1), await listConversations(a, 2)];
  expect([first.rows.length, first.more, second.rows.length, second.more]).toEqual([inboxPageSize, true, 1, false]);
  expect(first.rows[0].id).toBe(conversationId);
  expect(new Set([...first.rows, ...second.rows].map(r => r.id)).size).toBe(inboxPageSize + 1);
});

it("guarda una sola foto privada aunque se repita el evento en paralelo", async () => {
  const png = await sharp({ create: { width: 1600, height: 800, channels: 3, background: "blue" } }).png().toBuffer();
  const download = vi.fn(async () => png);
  const adapter = simulatedAdapter(undefined, download);
  const events = adapter.parse({ messages: [{ channelExternalId: channel, externalId: "foto1",
    externalUserId: "persona", phone: null, name: null, body: "¿En azul?", sentAt: new Date(), photoId: "azul" }] });
  await Promise.all([1, 2, 3].map(() => processEvents("simulado", events, adapter.downloadPhoto)));
  expect(download).toHaveBeenCalledExactlyOnceWith(channel, "azul");
  const history = (await getConversation(a, conversationId))!.messages;
  expect(history).toHaveLength(2);
  const photo = history.find(m => m.externalId === "foto1")!;
  expect(photo.photo).toEqual({ available: true });
  expect(photo.body).toBe("¿En azul?");
  const read = () => GET(new Request("http://localhost"), { params: Promise.resolve({ id: photo.id }) });
  const response = await read();
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await sharp(Buffer.from(await response.arrayBuffer())).metadata()).toMatchObject({ format: "jpeg", width: 1280 });
  auth.mockResolvedValueOnce({ businessId: b }).mockResolvedValueOnce(null);
  expect((await read()).status).toBe(404);
  expect((await read()).status).toBe(401);
});

it("conserva el historial y la descripción si falla la descarga o el archivo es inválido", async () => {
  const adapter = simulatedAdapter(undefined, async (_, id) => {
    if (id === "caída") throw new Error("sin conexión");
    return Buffer.from("<svg/>");
  });
  const events = adapter.parse({ messages: ["caída", "inválido"].map(photoId => ({
    channelExternalId: channel, externalId: photoId, externalUserId: "persona", phone: null, name: null,
    body: "Talla M", sentAt: new Date(), photoId,
  })) });
  await processEvents("simulado", events, adapter.downloadPhoto);
  const history = (await getConversation(a, conversationId))!.messages;
  expect(history).toHaveLength(3);
  for (const m of history.filter(m => m.photo)) expect(m).toMatchObject({ body: "Talla M", photo: { available: false } });
  expect(history.filter(m => m.photo)).toHaveLength(2);
});
