import { dropOldReferences, recoverPhoto } from "@/lib/messaging/photo";
import sharp from "sharp";
import { simulatedAdapter } from "@/lib/messaging/simulated";
import { processEvents } from "@/lib/messaging/events";
import { GET, POST as retryPhoto } from "./[id]/foto/route";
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

it("recupera una foto tras una caída con dos reentregas y conserva la referencia original", async () => {
  const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "blue" } }).png().toBuffer();
  const download = vi.fn(async () => png).mockRejectedValueOnce(new Error("sin conexión"));
  const adapter = simulatedAdapter(undefined, download);
  const event = { channelExternalId: channel, externalId: "pendiente", externalUserId: "persona",
    phone: null, name: null, body: "Azul", sentAt: new Date(), photoId: "privada" };
  const deliver = (photoId: string) => processEvents("simulado", adapter.parse({ messages: [{ ...event, photoId }] }), adapter.downloadPhoto);
  await deliver("privada");
  const history = async () => (await getConversation(a, conversationId))!.messages.filter(m => m.photo);
  expect((await history())[0].photo).toEqual({ available: false });
  await Promise.all([deliver("otra"), deliver("otra")]);
  await deliver("otra");
  expect(download).toHaveBeenCalledTimes(2);
  expect(download).toHaveBeenLastCalledWith(channel, "privada");
  expect(await history()).toMatchObject([{ body: "Azul", photo: { available: true } }]);
});

it("solo la tienda original puede retomar una descarga interrumpida y una respuesta tardía no sobrescribe la foto", async () => {
  await receive({ photoId: "privada", externalId: "sin-descarga" });
  const { id: messageId } = await db.message.findFirstOrThrow({ where: { businessId: a, externalId: "sin-descarga" } });
  const where = { messageId };
  const image = (width: number) => sharp({ create: { width, height: 10, channels: 3, background: "red" } }).png().toBuffer();
  const download = vi.fn(async () => image(30));
  expect(await recoverPhoto(b, messageId, "simulado", download)).toBe(false);
  expect(await recoverPhoto(a, messageId, "whatsapp", download)).toBe(false);
  const first = await recoverPhoto(a, messageId, "simulado", async () => {
    expect(await recoverPhoto(a, messageId, "simulado", download)).toBe(false);
    expect(download).not.toHaveBeenCalled();
    await db.pendingPhoto.update({ where, data: { expiresAt: new Date(0) } });
    expect(await recoverPhoto(a, messageId, "simulado", download)).toBe(true);
    return image(10);
  });
  expect(first).toBe(false);
  expect(download).toHaveBeenCalledExactlyOnceWith(channel, "privada");
  expect(await db.pendingPhoto.findUnique({ where })).toBeNull();
  const photo = await db.messagePhoto.findUniqueOrThrow({ where });
  expect((await sharp(photo.jpeg!).metadata()).width).toBe(30);
});

it("descarta referencias de archivos inválidos y deja de descargar tras tres fallos del proveedor", async () => {
  const download = vi.fn(async (_channel: string, id: string) => {
    if (id === "inválido") return Buffer.from("<svg/>");
    throw new Error("sin conexión");
  });
  for (const photoId of ["inválido", "caída"]) {
    const event = { channelExternalId: channel, externalId: photoId, externalUserId: "persona",
      phone: null, name: null, body: "Azul", sentAt: new Date(), photoId };
    for (let i = 0; i < 5; i++) await receiveMessage("simulado", event, download);
    expect(download.mock.calls.filter(([, id]) => id === photoId)).toHaveLength(photoId === "inválido" ? 1 : 3);
  }
  expect(await db.pendingPhoto.count({ where: { photo: { message: { businessId: a } } } })).toBe(0);
  const rows = (await getConversation(a, conversationId))!.messages.filter(m => m.photo);
  expect(rows.map(m => [m.body, m.photo?.available])).toEqual([["Azul", false], ["Azul", false]]);
});

async function pendingWhatsApp() {
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "1");
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "prueba");
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { provider: "whatsapp", externalId: "11223344" } });
  await receiveMessage("whatsapp", { channelExternalId: "11223344", externalId: "imagen", externalUserId: "persona",
    name: null, phone: null, sentAt: new Date(), body: "Azul", photoId: "123456789" }, async () => { throw Error(); });
  const { id } = await db.message.findFirstOrThrow({ where: { businessId: a, externalId: "imagen" } });
  const retry = (extra = {}, type = "application/json") => retryPhoto(new Request("http://localhost", {
    method: "POST", headers: { "Content-Type": type }, body: JSON.stringify({ businessId: a, failures: 1, ...extra }),
  }), { params: Promise.resolve({ id }) });
  return { id, retry };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("recupera una foto desde la conversación sin repetir el webhook ni descargar dos veces", async () => {
  const { id, retry } = await pendingWhatsApp();
  const history = await getConversation(a, conversationId);
  expect(history!.messages.find(m => m.id === id)?.retryFailures).toBe(1);
  expect(JSON.stringify(history)).not.toContain("123456789");
  const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "blue" } }).png().toBuffer();
  const url = "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123456789";
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(Error())
    .mockResolvedValueOnce(Response.json({ id: "123456789", url, mime_type: "image/png", file_size: png.length }))
    .mockResolvedValueOnce(new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } }));
  auth.mockResolvedValueOnce(null);
  expect((await retry()).status).toBe(401);
  expect((await retry({}, "text/plain")).status).toBe(415);
  expect((await retry({ mediaId: "999" })).status).toBe(422);
  auth.mockResolvedValue({ businessId: b });
  expect((await retry()).status).toBe(403);
  expect((await retry({ businessId: b })).status).toBe(404);
  auth.mockResolvedValue({ businessId: a });
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "");
  expect((await retry()).status).toBe(403);
  expect((await getConversation(a, conversationId))!.messages.find(m => m.id === id)?.retryFailures).toBeNull();
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "1");
  expect(http).not.toHaveBeenCalled();
  const results = await Promise.all([retry(), retry()]);
  expect(await Promise.all(results.map(r => r.json()))).toContainEqual({ available: true, failures: null });
  expect(await (await retry()).json()).toEqual({ available: true, failures: null });
  expect(http).toHaveBeenCalledTimes(2);
  expect((await GET(new Request("http://localhost"), { params: Promise.resolve({ id }) })).status).toBe(200);
  expect((await getConversation(a, conversationId))!.messages).toHaveLength(2);
});

it("un toque repetido tras un fallo rápido no gasta el último intento compartido con el webhook", async () => {
  const { retry } = await pendingWhatsApp();
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(Error());
  for (const response of await Promise.all([retry(), retry()])) expect(response.status).toBe(200);
  expect(await (await retry()).json()).toEqual({ available: false, failures: 2 });
  expect(http).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 2; i++)
    expect(await (await retry({ failures: 2 })).json()).toEqual({ available: false, failures: null });
  expect(http).toHaveBeenCalledTimes(2);
});

it("reserva espacio por tienda para una sola de dos fotos simultáneas y permite recuperar la otra", async () => {
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } }).png().toBuffer();
  const other = crypto.randomUUID();
  await db.messagingChannel.create({ data: { businessId: b, provider: "simulado", externalId: other } });
  const inB = (id: string) => receiveMessage("simulado", { channelExternalId: other, externalId: id,
    externalUserId: "persona", phone: null, name: null, body: "Roja", sentAt: new Date(), photoId: id }, async () => png);
  await inB("primera");
  const saved = (businessId: string) => db.messagePhoto.findMany({ where: { message: { businessId }, available: true } });
  const bytes = (await saved(b))[0].jpeg!.length;
  vi.stubEnv("MESSAGE_PHOTO_QUOTA_BYTES", String(2 * bytes));
  vi.stubEnv("MESSAGE_PHOTO_QUOTA_BYTES_" + a, String(bytes));
  for (const id of ["uno", "dos"]) await receive({ externalId: id, photoId: id, body: "Roja" });
  const photos = await db.message.findMany({ where: { businessId: a, photo: { isNot: null } } });
  let started = 0;
  let release!: () => void;
  const both = new Promise<void>(resolve => { release = resolve; });
  await Promise.all(photos.map(m => recoverPhoto(a, m.id, "simulado", async () => {
    if (++started === 2) release();
    await both;
    return png;
  })));
  expect(await saved(a)).toHaveLength(1);
  const pending = await db.pendingPhoto.findFirstOrThrow({ where: { photo: { message: { businessId: a } } } });
  expect(pending).toMatchObject({ failures: 0, claim: null, expiresAt: null });
  expect((await getConversation(a, conversationId))!.messages.filter(m => m.body === "Roja")).toHaveLength(2);
  await inB("segunda");
  expect(await saved(b)).toHaveLength(2);
  const download = vi.fn(async () => png);
  await recoverPhoto(a, pending.messageId, "simulado", download);
  expect(download).not.toHaveBeenCalled();
  vi.stubEnv("MESSAGE_PHOTO_QUOTA_BYTES_" + a, String(2 * bytes - 1));
  await recoverPhoto(a, pending.messageId, "simulado", download);
  expect(await saved(a)).toHaveLength(1);
  vi.stubEnv("MESSAGE_PHOTO_QUOTA_BYTES_" + a, String(2 * bytes));
  expect(await recoverPhoto(a, pending.messageId, "simulado", download)).toBe(true);
  expect(await saved(a)).toHaveLength(2);
});

it("una cuota agotada o inválida conserva la referencia y no consume un intento de WhatsApp", async () => {
  const { id, retry } = await pendingWhatsApp();
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(Error());
  for (const limit of ["0", "-1", "1.2", "2MB", "9007199254740992"]) {
    vi.stubEnv("MESSAGE_PHOTO_QUOTA_BYTES", limit);
    expect((await getConversation(a, conversationId))?.storageFull).toBe(true);
    expect((await retry()).status).toBe(507);
  }
  expect(http).not.toHaveBeenCalled();
  expect(await db.pendingPhoto.findUnique({ where: { messageId: id } }))
    .toMatchObject({ failures: 1, claim: null, expiresAt: null, mediaId: "123456789" });
});

it("caduca referencias de fotos solo con un plazo configurado y sin tocar mensajes ni descargas en curso", async () => {
  const now = new Date(), day = 86_400_000, old = new Date(now.getTime() - 7 * day);
  const other = crypto.randomUUID();
  await db.messagingChannel.create({ data: { businessId: b, provider: "simulado", externalId: other } });
  const add = async (channelExternalId: string, id: string, createdAt: Date) => {
    await receiveMessage("simulado", { channelExternalId, externalId: id, externalUserId: "persona", phone: null, name: null, body: id, sentAt: now, photoId: id }, async () => { throw Error(); });
    const { id: messageId } = await db.message.findFirstOrThrow({ where: { body: id } });
    await db.message.update({ where: { id: messageId }, data: { createdAt } });
    return messageId;
  };
  const expired = await add(other, "ajena-vencida", old), busy = await add(other, "ajena-en-curso", old), recent = await add(other, "ajena-reciente", new Date(old.getTime() + 1));
  await db.pendingPhoto.update({ where: { messageId: busy }, data: { claim: "otra", expiresAt: new Date(now.getTime() + 1) } });
  for (const invalid of [undefined, "", "0", "-7", "1.5", "siete"]) expect(await dropOldReferences(now, invalid)).toBe(0);
  await dropOldReferences(now, "7");
  const left = (await db.pendingPhoto.findMany({ where: { messageId: { in: [expired, busy, recent] } } })).map(p => p.messageId);
  expect(left.sort()).toEqual([busy, recent].sort());
  expect(await db.messagePhoto.count({ where: { messageId: { in: [expired, busy, recent] } } })).toBe(3);
  expect(await db.message.findUnique({ where: { id: expired } })).toMatchObject({ body: "ajena-vencida" });
});
