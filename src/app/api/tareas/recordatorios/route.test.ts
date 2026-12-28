import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { receiveMessage, sendReply } from "@/lib/messaging";
import { draftReply } from "@/lib/messaging/draft";
import { reminderHours } from "@/lib/messaging/input";
import { moved, reminderTime, runReminders, stoppedBySeller } from "@/lib/messaging/reminders";
import { simulatedAdapter } from "@/lib/messaging/simulated";
import { DELETE, PATCH } from "../../mensajes/recordatorio/route";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireApiUser: mocks.user }));
const hour = 3_600_000;
let a: string, b: string, conversationId: string, productId: string, customerId: string, sent: string[];
let result: "aceptado" | "rechazado" | "incierto";
const user = () => ({ id: "ana", name: "Ana", businessId: a });
const link = (path: string) => "https://tienda.example" + path;
const adapterFor = () => ({ ...simulatedAdapter(), send: async (message: { body: string }) => {
  sent.push(message.body);
  await new Promise(resolve => setTimeout(resolve, 20));
  return result === "aceptado" ? { status: result, externalId: crypto.randomUUID() } : result === "rechazado" ? { status: result, reason: "No" } : { status: result };
} }) as ReturnType<typeof simulatedAdapter>;
const receive = (body: string) => receiveMessage("simulado", { channelExternalId: "canal-" + a, externalId: crypto.randomUUID(), externalUserId: "persona", phone: "+526620000000", name: "Luz", body, sentAt: new Date() });
const request = (body: object) => new Request("http://localhost/api", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const enable = (reminders = true, businessId = a) => PATCH(request({ businessId, reminders }));
const consent = (granted: boolean) => db.customerConsent.create({ data: { businessId: a, customerId, purpose: "Seguimiento", granted, source: "Mostrador", actorId: "ana", owner: "Ana", requestKey: crypto.randomUUID() } });
async function answer() {
  const draft = await draftReply(a, conversationId, link);
  await sendReply(user(), { conversationId, requestKey: crypto.randomUUID(), body: draft.body, draftId: draft.id }, adapterFor);
  sent = [];
}
const reminder = () => db.reminder.findFirst({ where: { businessId: a } });
/** Mediodía de hoy en Hermosillo: las pruebas no dependen de la hora en que corren. */
const noon = () => new Date(new Date().toISOString().slice(0, 10) + "T19:00:00Z");
/** Coloca la conversación tres horas antes del mediodía y vence el recordatorio. */
async function due() {
  const inboundAt = new Date(noon().getTime() - 3 * hour);
  await db.conversation.update({ where: { id: conversationId }, data: { lastInboundAt: inboundAt } });
  await db.reminder.updateMany({ where: { businessId: a }, data: { inboundAt, dueAt: new Date(noon().getTime() - 1000) } });
}
const run = (now = noon()) => runReminders(link, { now, adapterFor });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon() });
  vi.stubEnv("CRON_SECRET", "secreto-ficticio-123");
  sent = []; result = "aceptado";
  a = (await db.business.create({ data: { name: "A", slug: crypto.randomUUID() } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
  mocks.user.mockResolvedValue(user());
  await db.messagingChannel.create({ data: { businessId: a, provider: "simulado", externalId: "canal-" + a, sendingEnabled: true } });
  productId = (await db.product.create({ data: { businessId: a, reference: "PZ-AAAAAAAAAA", name: "Chamarra negra", category: "Ropa", condition: "Buen estado", description: "Talla M", photoPath: "/x.jpg", costCents: 12345, priceCents: 35000 } })).id;
  await receive("¿Tienes PZ-AAAAAAAAAA?");
  const conversation = await db.conversation.findFirstOrThrow({ where: { businessId: a } });
  conversationId = conversation.id; customerId = conversation.customerId!;
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await db.opportunity.deleteMany({ where: { businessId: { in: [a, b] } } });
  await db.sale.deleteMany({ where: { businessId: { in: [a, b] } } });
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

it("elige una hora de día dentro de las 24 horas", () => {
  for (let h = 0; h < 24; h++) {
    const inbound = new Date(Date.UTC(2026, 11, 31, h, 30)), at = reminderTime(inbound, inbound)!;
    const local = (at.getUTCHours() + 17) % 24;
    expect(local).toBeGreaterThanOrEqual(9);
    expect(local).toBeLessThan(20);
    expect(at.getTime() - inbound.getTime()).toBeGreaterThanOrEqual(3 * hour);
    expect(at.getTime() - inbound.getTime()).toBeLessThanOrEqual(20 * hour);
  }
  // Escribió a las 10:00. Si contestas tarde se usa la apertura siguiente, y después ya no alcanza.
  const inbound = new Date("2026-12-31T17:00:00Z");
  expect(reminderTime(inbound, new Date(inbound.getTime() + 18 * hour))?.toISOString()).toBe("2027-01-01T16:00:00.000Z");
  expect(reminderTime(inbound, new Date(inbound.getTime() + 21 * hour))).toBeNull();
});

it("ninguna combinación de horario sale de las 24 horas ni de lo elegido", () => {
  for (const opensAt of reminderHours.opensAt) for (const closesAt of reminderHours.closesAt) for (const waitHours of reminderHours.waitHours)
    for (let h = 0; h < 24; h++) for (const delay of [0, 5, 12, 19]) {
      const inbound = new Date(Date.UTC(2026, 11, 31, h, 30)), now = new Date(inbound.getTime() + delay * hour);
      const at = reminderTime(inbound, now, { opensAt, closesAt, waitHours });
      if (!at) continue;
      const local = (at.getUTCHours() + 17) % 24;
      if (local < opensAt || local >= closesAt || at.getTime() - now.getTime() < 3 * hour || at.getTime() - inbound.getTime() > 23 * hour)
        throw new Error(JSON.stringify({ opensAt, closesAt, waitHours, h, delay, at }));
    }
});

it("no programa nada sin activarlo o sin permiso del cliente", async () => {
  await consent(true);
  await answer();
  expect(await reminder()).toBeNull();
  await consent(false);
  await consent(true);
  await enable();
  await db.customerConsent.deleteMany({ where: { customerId } });
  await receive("¿Sigue disponible PZ-AAAAAAAAAA?");
  await answer();
  expect(await reminder()).toBeNull();
});

it("dos procesos a la vez envían un solo recordatorio con datos vigentes", async () => {
  await enable(); await consent(true); await answer(); await due();
  expect(await runReminders(link, { now: new Date(noon().getTime() + 10 * hour), adapterFor })).toMatchObject({ enviado: 0 });
  const totals = await Promise.all([run(), run(), run()]);
  expect(totals.reduce((sum, t) => sum + t.enviado, 0)).toBe(1);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("Hola, Luz.\nChamarra negra (PZ-AAAAAAAAAA) sigue disponible en $350.00 MXN.");
  expect(sent[0]).toContain("responde BAJA");
  expect(sent[0]).not.toContain("123.45");
  expect(await reminder()).toMatchObject({ status: "enviado", reason: null });
  await run();
  await receive("Sí, ¿cuánto cuesta PZ-AAAAAAAAAA?");
  await answer();
  expect(await reminder()).toMatchObject({ status: "enviado" });
  expect(sent).toHaveLength(0);
});

const cases: [string, string, () => Promise<unknown>][] = [
  ["la pieza se vendió", "Cambió el precio", () => db.product.update({ where: { id: productId }, data: { status: "SOLD" } })],
  ["revocó el permiso", "baja", () => consent(false)],
  ["escribió BAJA", "La conversación continuó|baja", () => receive("BAJA")],
  ["volvió a escribir", moved, () => receive("¿Y en azul?")],
  ["respondió el vendedor", moved, async () => { vi.setSystemTime(noon().getTime() + 60_000); await sendReply(user(), { conversationId, requestKey: crypto.randomUUID(), body: "Te espero" }, adapterFor); sent = []; }],
  ["la oportunidad se cerró", "cerrada", () => db.opportunity.updateMany({ where: { businessId: a }, data: { status: "Perdida" } })],
  ["se apagó el envío", "desactivados", () => db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: false } })],
  ["se apagaron los recordatorios", "apagados", () => enable(false)],
];
it.each(cases)("no envía si %s", async (_, reason, change) => {
  await enable(); await consent(true); await answer(); await due(); await change();
  await run();
  expect(sent).toHaveLength(0);
  const row = await reminder();
  expect(row).toMatchObject({ status: "cancelado" });
  expect(row!.reason).toMatch(new RegExp(reason));
});

it("cancelar es definitivo y no cruza negocios", async () => {
  await enable(); await consent(true); await answer();
  const { id } = (await reminder())!;
  mocks.user.mockResolvedValue({ ...user(), businessId: b });
  expect((await DELETE(request({ businessId: b, id }))).status).toBe(409);
  expect((await DELETE(request({ businessId: a, id }))).status).toBe(403);
  expect(await reminder()).toMatchObject({ status: "programado" });
  mocks.user.mockResolvedValue(user());
  expect((await DELETE(request({ businessId: a, id }))).status).toBe(200);
  expect((await DELETE(request({ businessId: a, id }))).status).toBe(409);
  await receive("¿Sigue PZ-AAAAAAAAAA?");
  await answer();
  expect(await reminder()).toMatchObject({ status: "cancelado", reason: stoppedBySeller });
});

it("si el cliente continúa y el vendedor contesta, se reprograma", async () => {
  await enable(); await consent(true); await answer(); await due();
  await receive("¿Me mandas PZ-AAAAAAAAAA?");
  await run();
  expect(await reminder()).toMatchObject({ status: "cancelado", reason: moved });
  await answer();
  expect(await reminder()).toMatchObject({ status: "programado", reason: null });
});

it("no repite un envío incierto ni uno interrumpido", async () => {
  await enable(); await consent(true); await answer(); await due();
  result = "incierto";
  expect(await run()).toMatchObject({ incierto: 1 });
  await run();
  expect(sent).toHaveLength(1);
  const { id } = (await reminder())!;
  // El proceso murió después de llamar al canal.
  await db.message.updateMany({ where: { requestKey: id }, data: { status: "pendiente" } });
  await db.reminder.update({ where: { id }, data: { status: "enviando", claimedAt: new Date(noon().getTime() - 10 * 60_000) } });
  await run();
  expect(await reminder()).toMatchObject({ status: "incierto" });
  expect(sent).toHaveLength(1);
});

it("retoma el que se interrumpió antes de registrar el mensaje y cierra el rechazado", async () => {
  await enable(); await consent(true); await answer(); await due();
  const { id } = (await reminder())!;
  await db.reminder.update({ where: { id }, data: { status: "enviando", claimedAt: noon() } });
  await run();
  expect(sent).toHaveLength(0);
  result = "rechazado";
  await db.reminder.update({ where: { id }, data: { claimedAt: new Date(noon().getTime() - 10 * 60_000) } });
  expect(await run()).toMatchObject({ fallido: 1 });
  expect(sent).toHaveLength(1);
  expect(await reminder()).toMatchObject({ status: "fallido", reason: "El canal lo rechazó." });
});

it("la cola exige su secreto y activar exige que exista", async () => {
  const call = (authorization?: string) => GET(new Request("http://localhost/api/tareas/recordatorios", { headers: authorization ? { authorization } : {} }));
  expect((await call()).status).toBe(401);
  expect((await call("Bearer otro")).status).toBe(401);
  expect(await (await call("Bearer secreto-ficticio-123")).json()).toEqual({ enviado: 0, cancelado: 0, fallido: 0, incierto: 0 });
  vi.stubEnv("CRON_SECRET", "corto");
  expect((await call("Bearer corto")).status).toBe(404);
  expect((await enable()).status).toBe(409);
  expect((await enable(true, b)).status).toBe(403);
  expect((await enable(false)).status).toBe(200);
  mocks.user.mockResolvedValue(null);
  expect((await enable()).status).toBe(401);
});

it("respeta el horario de cada tienda y rechaza otros valores", async () => {
  const set = (schedule: unknown, businessId = a) => PATCH(request({ businessId, reminders: true, schedule }));
  for (const bad of [{ opensAt: 3, closesAt: 20, waitHours: 20 }, { opensAt: 9, closesAt: 23, waitHours: 20 }, { opensAt: 9, closesAt: 20, waitHours: 30 }, { opensAt: 9 }, "9"]) expect((await set(bad)).status).toBe(422);
  expect((await set({ opensAt: 12, closesAt: 16, waitHours: 3 })).status).toBe(200);
  await consent(true); await answer();
  expect((await reminder())!.dueAt.getUTCHours()).toBe(22);
  await due();
  expect(await run(new Date(noon().getTime() + 5 * hour))).toMatchObject({ enviado: 0, cancelado: 0 });
  expect(await reminder()).toMatchObject({ status: "programado" });
  await enable();
  expect(await db.automation.findUnique({ where: { businessId: a } })).toMatchObject({ opensAt: 12, waitHours: 3 });
  expect(await run()).toMatchObject({ enviado: 1 });
});
