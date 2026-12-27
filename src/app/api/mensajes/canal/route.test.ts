import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { receiveMessage } from "@/lib/messaging";
import { getWhatsAppChannel, whatsappReady } from "@/lib/messaging/channel";
import { DELETE, PATCH, POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
const code = "codigo-de-alta-de-prueba";
let a: string, b: string, externalId: string, other: string;
const digits = () => "9" + String(Math.floor(Math.random() * 1e14)).padStart(14, "0");

beforeEach(async () => {
  vi.stubEnv("WHATSAPP_APP_SECRET", "secreto");
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "token");
  vi.stubEnv("WHATSAPP_LINK_CODE", code);
  [externalId, other] = [digits(), digits()];
  const shop = async () => (await db.business.create({ data: { name: "Bazar", slug: crypto.randomUUID() } })).id;
  [a, b] = [await shop(), await shop()];
  auth.mockResolvedValue({ id: "ana", businessId: a });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

const call = (method: "POST" | "DELETE", body: object, type = "application/json") => (method === "POST" ? POST : DELETE)(
  new Request("http://localhost/api/mensajes/canal", { method, headers: { "Content-Type": type }, body: JSON.stringify(body) }));
const link = (extra: object = {}) => call("POST", { businessId: a, externalId, code, ...extra });
const unlink = (extra: object = {}) => call("DELETE", { businessId: a, externalId, ...extra });
const channels = () => db.messagingChannel.findMany({ where: { businessId: { in: [a, b] } } });
const asB = () => auth.mockResolvedValue({ id: "beto", businessId: b });

it("asocia con envíos apagados, repite sin duplicar y desde entonces recibe", async () => {
  expect((await Promise.all([link(), link()])).map(r => r.status)).toEqual([200, 200]);
  expect((await link()).status).toBe(200);
  expect(await channels()).toMatchObject([{ businessId: a, provider: "whatsapp", externalId, sendingEnabled: false }]);
  expect(await getWhatsAppChannel(a)).toEqual({ externalId, sendingEnabled: false, removable: true, lastInboundAt: null });
  expect(await getWhatsAppChannel(b)).toBeNull();
});

it("sin el código correcto no asocia ni revela si el número está ocupado", async () => {
  await link();
  asB();
  const wrong = await link({ businessId: b, code: "otro" });
  expect([wrong.status, (await wrong.json()).error]).toEqual([409, "El código de alta no es correcto."]);
  const taken = await link({ businessId: b });
  expect([taken.status, (await taken.json()).error]).toEqual([409, "Ese número ya está asociado a otra tienda."]);
  expect(await channels()).toMatchObject([{ businessId: a }]);
});

it("no ofrece el alta si falta configuración o el código es corto", async () => {
  expect(whatsappReady()).toBe(true);
  for (const [name, value] of [["WHATSAPP_APP_SECRET", ""], ["WHATSAPP_VERIFY_TOKEN", ""], ["WHATSAPP_LINK_CODE", ""], ["WHATSAPP_LINK_CODE", "corto"]]) {
    const before = process.env[name];
    vi.stubEnv(name, value);
    expect(whatsappReady()).toBe(false);
    expect((await link({ code: value || code })).status).toBe(409);
    vi.stubEnv(name, before);
  }
  expect(await channels()).toEqual([]);
});

it("dos tiendas o dos números a la vez dejan una sola asociación", async () => {
  auth.mockResolvedValueOnce({ id: "ana", businessId: a }).mockResolvedValueOnce({ id: "beto", businessId: b });
  expect((await Promise.all([link(), link({ businessId: b })])).map(r => r.status).sort()).toEqual([200, 409]);
  expect(await channels()).toHaveLength(1);
  await db.messagingChannel.deleteMany({ where: { businessId: { in: [a, b] } } });
  auth.mockResolvedValue({ id: "ana", businessId: a });
  expect((await Promise.all([link(), link({ externalId: other })])).map(r => r.status).sort()).toEqual([200, 409]);
  expect(await channels()).toHaveLength(1);
});

it("rechaza sesión ausente, otra tienda, otro formato y un teléfono en lugar del identificador", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await link()).status).toBe(401);
  expect((await link({ businessId: b })).status).toBe(403);
  expect((await call("POST", { businessId: a, externalId, code }, "text/plain")).status).toBe(415);
  for (const wrong of ["", "abc", "12 34567", "6621234567", "526621234567", "5216621234567"]) expect((await link({ externalId: wrong })).status).toBe(422);
  expect((await link({ code: " " })).status).toBe(422);
  expect((await link({ sendingEnabled: true })).status).toBe(422);
  expect(await channels()).toEqual([]);
});

it("quita un alta equivocada, nunca la ajena ni una con conversaciones", async () => {
  await link();
  asB();
  expect((await unlink()).status).toBe(403);
  expect((await unlink({ businessId: b })).status).toBe(200);
  expect(await channels()).toHaveLength(1);
  auth.mockResolvedValue({ id: "ana", businessId: a });
  expect((await unlink()).status).toBe(200);
  expect((await unlink()).status).toBe(200);
  expect(await channels()).toEqual([]);
  await link();
  await receiveMessage("whatsapp", { channelExternalId: externalId, externalId: "m", externalUserId: "MX.1", phone: null, name: null, body: "Hola", sentAt: new Date() });
  expect((await unlink()).status).toBe(409);
  expect(await db.message.count({ where: { businessId: a } })).toBe(1);
  expect(await getWhatsAppChannel(a)).toMatchObject({ removable: false, lastInboundAt: expect.any(Date) });
});

it("activa los envíos solo con permiso del servidor y siempre permite apagarlos", async () => {
  await link();
  const change = (sendingEnabled: unknown, extra: object = {}) => PATCH(new Request("http://localhost/api/mensajes/canal", { method: "PATCH",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ businessId: a, externalId, sendingEnabled, ...extra }) }));
  const enabled = async () => (await channels())[0].sendingEnabled;
  expect((await change(true)).status).toBe(409);
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "permiso");
  expect((await change("sí")).status).toBe(422);
  expect((await change(true, { externalId: other })).status).toBe(409);
  asB();
  expect((await change(true)).status).toBe(403);
  expect((await change(true, { businessId: b })).status).toBe(409);
  expect(await enabled()).toBe(false);
  auth.mockResolvedValue({ id: "ana", businessId: a });
  expect((await change(true)).status).toBe(200);
  expect((await link()).status).toBe(200);
  expect(await enabled()).toBe(true);
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
  expect((await change(false)).status).toBe(200);
  expect(await enabled()).toBe(false);
});
