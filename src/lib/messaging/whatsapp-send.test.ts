import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { receiveMessage, sendReply } from ".";
import { processEvents } from "./events";
import { getConversation } from "./inbox";
import { parseWhatsApp } from "./whatsapp";

let a: string, b: string, phone: string, conversationId: string;
const request = vi.fn<typeof fetch>();
const user = "MX.13491208655302741918";
beforeEach(async () => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "permiso-secreto");
  vi.stubGlobal("fetch", request.mockReset());
  vi.spyOn(console, "warn").mockImplementation(() => {});
  phone = crypto.randomUUID();
  const shop = async (externalId: string) => (await db.business.create({ data: { name: "Bazar", slug: crypto.randomUUID(),
    messagingChannels: { create: { provider: "whatsapp", externalId, sendingEnabled: true } } } })).id;
  [a, b] = [await shop(phone), await shop(phone + "-b")];
  await receive();
  conversationId = (await db.conversation.findFirstOrThrow({ where: { businessId: a } })).id;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

const receive = (externalUserId = user) => receiveMessage("whatsapp", { channelExternalId: phone, externalId: crypto.randomUUID(), externalUserId,
  phone: null, name: "Luz", body: "¿Sigue?", sentAt: new Date() });
const accept = () => Response.json({ messaging_product: "whatsapp", messages: [{ id: "wamid.OUT" }] });
const refuse = (code: number, status = 400) => Response.json({ error: { message: "teléfono 6620000000", code } }, { status });
const send = (requestKey: string = crypto.randomUUID(), id = conversationId) =>
  sendReply({ id: "ana", businessId: a }, { conversationId: id, requestKey, body: "Sí, disponible" });
const status = (requestKey: string, value = "delivered", phone_number_id = phone) => processEvents("whatsapp", parseWhatsApp({ object: "whatsapp_business_account",
  entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id }, statuses: [{ id: "wamid.OUT", status: value,
    timestamp: String(Math.floor(Date.now() / 1000)), biz_opaque_callback_data: requestKey }] } }] }] }));
const shown = async () => (await getConversation(a, conversationId))!.messages.at(-1)!.status;

it("envía el texto a Meta con el contrato documentado y una sola vez por clave", async () => {
  request.mockImplementation(async () => accept());
  const key = crypto.randomUUID();
  const results = await Promise.all([send(key), send(key)]);
  expect(results[0].id).toBe(results[1].id);
  expect(await send(key)).toMatchObject({ status: "aceptado", externalId: "wamid.OUT" });
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(url).toBe(`https://graph.facebook.com/v27.0/${phone}/messages`);
  expect(options).toMatchObject({ method: "POST", redirect: "error", headers: { Authorization: "Bearer permiso-secreto" } });
  expect(JSON.parse(String(options!.body))).toEqual({ messaging_product: "whatsapp", recipient_type: "individual", recipient: user, type: "text",
    text: { preview_url: false, body: "Sí, disponible" }, biz_opaque_callback_data: key });
});

it("usa el teléfono si la conversación no tiene ID de persona", async () => {
  request.mockImplementation(async () => accept());
  await receive("5216620000000");
  await send(undefined, (await db.conversation.findFirstOrThrow({ where: { externalUserId: "5216620000000", businessId: a } })).id);
  const body = JSON.parse(String(request.mock.calls[0][1]!.body));
  expect([body.to, body.recipient]).toEqual(["+5216620000000", undefined]);
});

it.each([[131047, "24 horas"], [131042, "pago"], [131030, "prueba"], [190, "permiso"], [130429, "demasiados"], [100, undefined]])(
  "el error %i no envía y explica el motivo", async (code, text) => {
    request.mockImplementation(async () => refuse(code));
    const result = await send();
    expect([result.status, result.externalId]).toEqual(["rechazado", null]);
    if (text) expect(result.reason).toContain(text);
    else expect(result.reason).toBeUndefined();
    const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(logged).toContain(String(code));
    expect(logged).not.toMatch(/6620000000|permiso-secreto/);
  });

it.each<[string, () => Promise<Response>]>([
  ["tiempo agotado", async () => { throw new DOMException("agotado", "TimeoutError"); }],
  ["falla del servidor", async () => refuse(100, 503)], ["código temporal", async () => refuse(131000)],
  ["respuesta que no es JSON", async () => new Response("<html>", { status: 502 })], ["éxito sin identificador", async () => Response.json({})],
])("%s queda incierto, no se reenvía y el aviso de entrega lo confirma", async (_name, respond) => {
  request.mockImplementation(respond);
  const key = crypto.randomUUID();
  for (let i = 0; i < 2; i += 1) expect((await send(key)).status).toBe("incierto");
  expect(request).toHaveBeenCalledTimes(1);
  await status(key, "delivered", phone + "-b");
  await status("clave-ajena");
  expect(await shown()).toBe("incierto");
  await status(key);
  expect(await shown()).toBe("entregado");
  expect(await send(key)).toMatchObject({ status: "aceptado", externalId: "wamid.OUT" });
});

it("no pierde la confirmación si el aviso llega antes que la respuesta", async () => {
  const key = crypto.randomUUID();
  request.mockImplementation(async () => { await status(key, "sent"); throw new Error("conexión perdida"); });
  expect(await send(key)).toMatchObject({ status: "aceptado", externalId: "wamid.OUT" });
  expect(await shown()).toBe("enviado");
});

it("sin permiso o con envíos apagados no llama a Meta", async () => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
  await expect(send()).rejects.toThrow("no está disponible");
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "permiso-secreto");
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: false } });
  await expect(send()).rejects.toThrow("desactivados");
  expect(request).not.toHaveBeenCalled();
});
