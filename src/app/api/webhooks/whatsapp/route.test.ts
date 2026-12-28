import sharp from "sharp";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { getConversation, listConversations } from "@/lib/messaging/inbox";
import { validSignature } from "@/lib/messaging/whatsapp";
import { GET, POST } from "./route";

const secret = "secreto-de-prueba";
let a: string, b: string, phoneA: string, phoneB: string;
beforeEach(async () => {
  vi.stubEnv("WHATSAPP_APP_SECRET", secret);
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "");
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "token-de-prueba");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const shop = async () => {
    const externalId = crypto.randomUUID();
    const { id } = await db.business.create({ data: { name: "Bazar", slug: externalId,
      messagingChannels: { create: { provider: "whatsapp", externalId } } } });
    return [id, externalId];
  };
  [a, phoneA] = await shop();
  [b, phoneB] = await shop();
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

const now = () => String(Math.floor(Date.now() / 1000));
const sign = (body: string | Uint8Array, key = secret) => "sha256=" + createHmac("sha256", key).update(body).digest("hex");
const post = (body: string, signature: string | null = sign(body)) => POST(new Request("http://localhost/api/webhooks/whatsapp", {
  method: "POST", body, headers: { "Content-Type": "application/json", ...(signature ? { "X-Hub-Signature-256": signature } : {}) } }));
const envelope = (value: object, phone = phoneA, field = "messages") => ({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [
  { field, value: { messaging_product: "whatsapp", metadata: { display_phone_number: "15550783881", phone_number_id: phone }, ...value } }] }] });
const user = "MX.13491208655302741918";
// Forma de los ejemplos publicados por Meta, con datos ficticios.
const text = (extra: object = {}) => ({ from: "526620000000", from_user_id: user, id: "wamid.A", timestamp: now(), type: "text", text: { body: "¿Sigue disponible? 👋" }, ...extra });
const contacts = [{ profile: { name: "Luz" }, wa_id: "526620000000", user_id: user }];
const send = (value: object, phone?: string) => post(JSON.stringify(envelope(value, phone)));
const conversations = (businessId = a) => db.conversation.findMany({ where: { businessId }, include: { messages: true }, orderBy: { createdAt: "asc" } });

it("verifica el alta solo con el token configurado", async () => {
  const get = (query: object) => GET(new Request("http://localhost/api/webhooks/whatsapp?" + new URLSearchParams({ ...query })));
  const valid = { "hub.mode": "subscribe", "hub.challenge": "1158201444", "hub.verify_token": "token-de-prueba" };
  const response = get(valid);
  expect([response.status, await response.text()]).toEqual([200, "1158201444"]);
  expect(get({ ...valid, "hub.verify_token": "otro" }).status).toBe(403);
  expect(get({ ...valid, "hub.mode": "unsubscribe" }).status).toBe(403);
  expect(get({}).status).toBe(403);
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "");
  expect(get({ ...valid, "hub.verify_token": "" }).status).toBe(503);
});

it("una firma ausente, ajena o de otro contenido no guarda nada", async () => {
  const body = JSON.stringify(envelope({ contacts, messages: [text()] }));
  for (const signature of [null, "", "sha256=", sign(body, "otro"), sign(body + " "), sign(body).replace("sha256", "sha1"), sign(body).slice(0, -1)])
    expect((await post(body, signature)).status).toBe(401);
  vi.stubEnv("WHATSAPP_APP_SECRET", "");
  expect((await post(body, sign(body, ""))).status).toBe(503);
  expect(await conversations()).toEqual([]);
  expect(validSignature(Buffer.from(body), sign(body), "")).toBe(false);
});

it("firma los bytes originales y guarda el mismo evento una vez", async () => {
  // Espacios y escapes Unicode: volver a serializar el JSON cambiaría la firma.
  const body = JSON.stringify(envelope({ contacts, messages: [text()] }), null, 3).replace("¿", "\\u00bf");
  const responses = await Promise.all([post(body), post(body), post(body)]);
  expect(responses.map(r => r.status)).toEqual([200, 200, 200]);
  const [conversation, ...rest] = await conversations();
  expect(rest).toEqual([]);
  expect(conversation).toMatchObject({ externalUserId: user, name: "Luz", phone: "+526620000000" });
  expect(conversation.messages).toMatchObject([{ body: "¿Sigue disponible? 👋", externalId: "wamid.A", status: "recibido" }]);
});

it("asigna cada mensaje al negocio de su número y omite los desconocidos", async () => {
  const batch = { object: "whatsapp_business_account", entry: [envelope({ messages: [text()] }), envelope({ messages: [text()] }, phoneB),
    envelope({ messages: [text()] }, "sin-registrar"), envelope({ messages: [text({ id: "wamid.otro" })] }, phoneA, "account_update")].flatMap(e => e.entry) };
  expect((await post(JSON.stringify(batch))).status).toBe(200);
  expect((await conversations(a)).flatMap(c => c.messages)).toHaveLength(1);
  expect((await conversations(b)).flatMap(c => c.messages)).toHaveLength(1);
  expect(console.warn).toHaveBeenCalledWith(expect.any(String), { unknown: 1, skipped: 0 });
});

it("acepta personas sin teléfono, prefijo móvil anterior y contenido que no es texto", async () => {
  await send({ contacts: [{ profile: { name: "Ana", username: "ana" }, user_id: "MX.2" }], messages: [text({ from: undefined, from_user_id: "MX.2", id: "1" })] });
  await send({ messages: [text({ from: "5216620000001", from_user_id: "MX.3", id: "2", type: "image", text: undefined, image: { id: "foto" } })] });
  const rows = await conversations();
  expect(rows).toMatchObject([{ phone: null, name: "Ana" }, { phone: "+526620000001", messages: [{ body: null }] }]);
});

it("un elemento ilegible no impide guardar los demás ni filtra su contenido", async () => {
  expect((await send({ messages: [{ id: "roto", text: { body: "privado" } }, text(), text({ id: "x", timestamp: "ayer" })],
    statuses: [{ id: "wamid.X", status: "inventado", timestamp: now() }] })).status).toBe(200);
  expect((await conversations())[0].messages).toHaveLength(1);
  expect(console.warn).toHaveBeenCalledWith(expect.any(String), { unknown: 0, skipped: 3 });
  expect((await post("{")).status).toBe(400);
  expect((await post("[]")).status).toBe(200);
  expect((await post(" ".repeat(3 * 1024 * 1024 + 1))).status).toBe(413);
});

it("muestra el último estado aunque los avisos lleguen antes, repetidos o en desorden", async () => {
  await send({ messages: [text()] });
  const [{ id, channelId }] = await conversations();
  const status = (value: string, messageId = "wamid.OUT") => send({ statuses: [{ id: messageId, status: value, timestamp: now(), recipient_user_id: user }] });
  await status("delivered");
  await db.message.create({ data: { businessId: a, channelId, conversationId: id, direction: "saliente", status: "aceptado",
    externalId: "wamid.OUT", body: "Sí", sentAt: new Date() } });
  const shown = async () => (await getConversation(a, id))!.messages.at(-1)!.status;
  expect(await shown()).toBe("entregado");
  await Promise.all([status("read"), status("sent"), status("delivered"), status("read")]);
  expect(await shown()).toBe("leído");
  await status("failed");
  expect(await shown()).toBe("leído");
  expect((await listConversations(a)).rows[0].messages[0].status).toBe("leído");
  await status("failed", "wamid.F");
  await status("sent", "wamid.F");
  expect((await db.deliveryStatus.findFirst({ where: { externalId: "wamid.F" } }))?.status).toBe("fallido");
  // Un estado no abre conversaciones ni toca el mensaje entrante.
  await status("read", "wamid.A");
  expect((await getConversation(a, id))!.messages[0].status).toBe("recibido");
  expect(await db.deliveryStatus.count({ where: { businessId: b } })).toBe(0);
});

it("conserva conversación, cliente y baja cuando la persona cambia de número", async () => {
  await send({ messages: [text()] });
  const customer = await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000" } });
  await db.customerConsent.create({ data: { businessId: a, customerId: customer.id, purpose: "Seguimiento", granted: false,
    source: "WhatsApp", actorId: "ana", owner: "Ana", requestKey: crypto.randomUUID() } });
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: true } });
  const system = { from: "526620000000", id: "wamid.S", timestamp: now(), type: "system",
    system: { type: "user_changed_number", body: "User...", user_id: "MX.nuevo", previous_user_id: user, wa_id: "526620000009" } };
  for (let i = 0; i < 2; i += 1) expect((await send({ messages: [system] })).status).toBe(200);
  await send({ messages: [text({ id: "wamid.B", from: "526620000009", from_user_id: "MX.nuevo" })] });
  const rows = await conversations();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ externalUserId: "MX.nuevo", phone: "+526620000009", customerId: customer.id });
  expect(rows[0].messages).toHaveLength(2);
  expect((await getConversation(a, rows[0].id))?.blocked).toContain("baja");
});

it("enlaza al mismo cliente si el mensaje nuevo llegó antes que el cambio de número", async () => {
  const customer = await db.customer.create({ data: { businessId: a, name: "Luz", phone: "+526620000000" } });
  await send({ messages: [text()] });
  await send({ messages: [text({ id: "wamid.B", from: undefined, from_user_id: "MX.nuevo" })] });
  await send({ messages: [{ id: "wamid.S", timestamp: now(), type: "system", system: { type: "user_changed_user_id", user_id: "MX.nuevo", previous_user_id: user } }] });
  expect((await conversations()).map(c => [c.customerId, c.messages.length])).toEqual([[customer.id, 1], [customer.id, 1]]);
});

it("responde 500 ante una falla temporal y el reintento completa sin duplicar", async () => {
  const value = { messages: [text(), text({ id: "wamid.B" })] };
  // Falla real de SQLite en el segundo mensaje del lote.
  await db.$executeRawUnsafe(`CREATE TRIGGER falla_prueba BEFORE INSERT ON "Message" WHEN NEW.externalId = 'wamid.B'
    BEGIN SELECT RAISE(ABORT, 'base ocupada 6620000000'); END`);
  try {
    expect((await send(value)).status).toBe(500);
  } finally {
    await db.$executeRawUnsafe("DROP TRIGGER falla_prueba");
  }
  expect((await conversations())[0].messages).toHaveLength(1);
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("6620000000");
  expect((await send(value)).status).toBe(200);
  expect((await conversations())[0].messages).toHaveLength(2);
});

it("respeta la baja internacional de la tienda aunque Meta omita el signo +", async () => {
  const phone = "+12025550123";
  const customer = await db.customer.create({ data: { businessId: a, name: "Luz", phone } });
  await db.customerConsent.create({ data: { businessId: a, customerId: customer.id, purpose: "Seguimiento",
    granted: false, source: "WhatsApp", actorId: "ana", owner: "Ana", requestKey: crypto.randomUUID() } });
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: true } });
  const messages = [text({ from: phone.slice(1) })];
  await send({ messages });
  await send({ messages }, phoneB);
  const [row] = await conversations();
  expect(row).toMatchObject({ phone, customerId: customer.id });
  expect((await getConversation(a, row.id))?.blocked).toContain("baja");
  expect(await conversations(b)).toMatchObject([{ phone, customerId: null }]);
});

it.each([["", "prueba"], ["1", " "]])("sin activación y permiso conserva solo el pie de foto (%#)", async (enabled, token) => {
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", enabled);
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", token);
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("inesperado"));
  const payload = { messages: [text({ type: "image", text: undefined, image: { id: "123", caption: "En azul" } })] };
  expect((await send(payload)).status).toBe(200);
  const [{ messages }] = await conversations();
  expect(messages).toMatchObject([{ body: "En azul" }]);
  expect(await db.pendingPhoto.findUnique({ where: { messageId: messages[0].id } })).toBeNull();
  expect(http).not.toHaveBeenCalled();
});

it("recupera la foto de WhatsApp con el canal original después de un fallo sin repetir el mensaje", async () => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "prueba");
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "1");
  const channel = "11223344";
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { externalId: channel } });
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "blue" } }).png().toBuffer();
  const url = "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123";
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("inesperado"))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ id: "123", url, mime_type: "image/png", file_size: String(png.length) }))
    .mockResolvedValueOnce(new Response(new Uint8Array(png), { headers: { "Content-Type": "application/octet-stream" } }));
  const photo = (id: string) => ({ messages: [text({ type: "image", image: { id, caption: "Azul" } })] });
  await send(photo("123"), "999999");
  await post(JSON.stringify(envelope(photo("123"), channel)), "firma inválida");
  expect(http).not.toHaveBeenCalled();
  expect((await send(photo("123"), channel)).status).toBe(200);
  expect(http).toHaveBeenCalledTimes(1);
  await send(photo("456"), channel);
  await send(photo("123"), channel);
  const lookup = "https://graph.facebook.com/v27.0/123?phone_number_id=" + channel;
  expect(http.mock.calls.map(([target]) => String(target))).toEqual([lookup, lookup, url]);
  for (const [, options] of http.mock.calls) {
    expect(options).toMatchObject({ cache: "no-store", redirect: "error", headers: { Authorization: "Bearer prueba" } });
  }
  const [{ messages }] = await conversations();
  expect(messages).toMatchObject([{ body: "Azul" }]);
  const saved = await db.messagePhoto.findUniqueOrThrow({ where: { messageId: messages[0].id }, include: { pending: true } });
  expect(saved).toMatchObject({ available: true, pending: null });
  expect((await sharp(saved.jpeg!).metadata()).format).toBe("jpeg");
  expect(await conversations(b)).toEqual([]);
});

it("guarda el lote antes de descargar y conserva sin fallos las fotos que no alcanzan turno", async () => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "prueba");
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "1");
  const channel = "11223344";
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { externalId: channel } });
  const photos = Array.from({ length: 7 }, (_, i) =>
    text({ id: "foto-" + i, type: "image", image: { id: String(100 + i) } }));
  let elapsed = 0;
  vi.spyOn(performance, "now").mockImplementation(() => elapsed);
  const counts: number[] = [];
  const http = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    counts.push(await db.message.count({ where: { businessId: a } }));
    elapsed += 10_000;
    throw new Error("Tiempo agotado");
  });
  const batch = { messages: [photos[0], ...photos, text()] };
  expect((await send(batch, channel)).status).toBe(200);
  expect(counts).toEqual([8, 8, 8, 8, 8]);
  expect(elapsed).toBeLessThan(60_000);
  const pending = () => db.pendingPhoto.findMany({ where: { photo: { message: { businessId: a } } },
    orderBy: { mediaId: "asc" }, select: { mediaId: true, failures: true, claim: true, expiresAt: true } });
  expect(await pending()).toEqual(photos.map((_, i) => ({
    mediaId: String(100 + i), failures: i < 5 ? 1 : 0, claim: null, expiresAt: null,
  })));
  expect((await send({ messages: photos.slice(5) }, channel)).status).toBe(200);
  expect(http).toHaveBeenCalledTimes(7);
  expect((await pending()).every(row => row.failures === 1)).toBe(true);
  const [{ messages }] = await conversations();
  expect(messages).toHaveLength(8);
  expect(messages).toContainEqual(expect.objectContaining({ body: text().text.body }));
});

it("libera la reserva sin penalizar la foto si el plazo vence al reclamarla", async () => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "prueba");
  vi.stubEnv("WHATSAPP_DOWNLOAD_PHOTOS", "1");
  const channel = "11223344";
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { externalId: channel } });
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("inesperado"));
  let elapsed = 0;
  vi.spyOn(performance, "now").mockImplementation(() => elapsed);
  const reserve = db.pendingPhoto.updateManyAndReturn.bind(db.pendingPhoto);
  vi.spyOn(db.pendingPhoto, "updateManyAndReturn").mockImplementation(args => {
    elapsed = 45_000;
    return reserve(args);
  });
  expect((await send({ messages: [text({ type: "image", image: { id: "123" } })] }, channel)).status).toBe(200);
  expect(http).not.toHaveBeenCalled();
  expect(await db.pendingPhoto.findFirst({ where: { photo: { message: { businessId: a } } } }))
    .toMatchObject({ mediaId: "123", failures: 0, claim: null, expiresAt: null });
});
