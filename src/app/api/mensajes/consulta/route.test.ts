import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { askUrl } from "@/lib/business-profile";
import { listOpportunities, recordContact } from "@/lib/crm";
import { db } from "@/lib/db";
import { receiveMessage } from "@/lib/messaging";
import { getConversation } from "@/lib/messaging/inbox";
import { asksToStop, mentionsIn } from "@/lib/messaging/inquiry";
import { pendingReplies } from "@/lib/messaging/pending";
import { dayKey } from "@/lib/report-day";
import { PUT } from "../../negocios/perfil/route";
import { POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
let a: string, b: string, channel: string;
let jacket: { id: string; reference: string }, other: typeof jacket;
const ana = () => ({ id: "ana", name: "Ana", businessId: a });

const piece = (businessId: string, reference: string, extra: object = {}) => db.product.create({ data: { businessId, reference, name: "Chamarra negra",
  category: "Ropa", condition: "Buen estado", description: "Talla M", photoPath: "/x.jpg", costCents: 20000, priceCents: 35000, ...extra } });
const receive = (body: string | null, extra: object = {}) => receiveMessage("simulado", { channelExternalId: channel, externalId: crypto.randomUUID(),
  externalUserId: "persona", phone: "+526620000000", name: "Luz", body, sentAt: new Date(), ...extra });
const crm = async (businessId = a) => ({ customers: await db.customer.count({ where: { businessId } }), opportunities: await db.opportunity.count({ where: { businessId } }),
  events: await db.contactEvent.count({ where: { businessId } }), links: await db.inquiry.count({ where: { businessId } }) });
const json = (url: string, method: string, body: unknown, type = "application/json") => new Request("http://localhost" + url, { method, headers: { "Content-Type": type }, body: JSON.stringify(body) });

beforeEach(async () => {
  channel = crypto.randomUUID();
  a = (await db.business.create({ data: { name: "A", slug: "a-" + channel, messagingChannels: { create: { provider: "simulado", externalId: channel } } } })).id;
  b = (await db.business.create({ data: { name: "B", slug: "b-" + channel } })).id;
  jacket = await piece(a, "PZ-AAAAAAAAAA");
  other = await piece(b, "PZ-BBBBBBBBBB");
  auth.mockResolvedValue(ana());
});
afterEach(() => db.business.deleteMany({ where: { id: { in: [a, b] } } }));

it("reconoce la pieza en el mensaje que prepara el catálogo", () => {
  const url = `https://tienda.example/catalogo/a-${channel}/productos/${jacket.id}`;
  const link = new URL(askUrl("+526621234567", { name: "Chamarra", reference: jacket.reference, url }));
  expect(link.origin + link.pathname).toBe("https://wa.me/526621234567");
  expect(mentionsIn(link.searchParams.get("text"), "a-" + channel)).toEqual({ ids: [jacket.id], references: [jacket.reference] });
  expect(mentionsIn(`(${url}). pz aaaaaaaaaa y pzaaaaaaaaaa`, "a-" + channel)).toEqual({ ids: [jacket.id], references: [jacket.reference] });
  expect(mentionsIn(url, "otra-tienda").ids).toEqual([]);
  expect(mentionsIn("¿Tienes pizarrones? PZ", "a")).toEqual({ ids: [], references: [] });
});

it("captura cliente y oportunidad una sola vez aunque el evento se repita en paralelo", async () => {
  await Promise.all([1, 2, 3].map(() => receive("Me interesa PZ-AAAAAAAAAA", { externalId: "uno" })));
  expect(await crm()).toEqual({ customers: 1, opportunities: 1, events: 1, links: 1 });
  const [row] = await listOpportunities(a);
  expect(row).toMatchObject({ status: "Nueva", origin: "WhatsApp", amountCents: 35000, productId: jacket.id, customer: { name: "Luz", phone: "+526620000000", consents: [] } });
  await receive("¿Y pz-aaaaaaaaaa sigue?");
  expect(await crm()).toEqual({ customers: 1, opportunities: 1, events: 2, links: 1 });
  const conversation = await db.conversation.findFirstOrThrow({ where: { businessId: a } });
  expect(await getConversation(a, conversation.id)).toMatchObject({ customer: { name: "Luz" }, inquiries: [{ id: row.id, status: "Nueva", product: { id: jacket.id } }] });
  expect(await getConversation(b, conversation.id)).toBeNull();
});

it("separa dos piezas del mismo mensaje en dos oportunidades de un solo cliente", async () => {
  await piece(a, "PZ-CCCCCCCCCC");
  await receive("PZ-AAAAAAAAAA y PZ-CCCCCCCCCC");
  expect(await crm()).toEqual({ customers: 1, opportunities: 2, events: 2, links: 2 });
});

it("guarda el mensaje sin inventar consultas de piezas ajenas, vendidas, apartadas o sin teléfono", async () => {
  await piece(a, "PZ-SSSSSSSSSS", { status: "SOLD" });
  await piece(a, "PZ-RRRRRRRRRR", { reservation: { create: { holder: "Eva", paidCents: 0, version: crypto.randomUUID() } } });
  for (const body of ["Hola", null, "PZ-BBBBBBBBBB " + other.id, "PZ-SSSSSSSSSS PZ-RRRRRRRRRR"]) expect(await receive(body)).toBe("guardado");
  expect(await receive("PZ-AAAAAAAAAA", { externalUserId: "sin-teléfono", phone: null })).toBe("guardado");
  expect(await crm()).toEqual({ customers: 0, opportunities: 0, events: 0, links: 0 });
  expect(await crm(b)).toEqual({ customers: 0, opportunities: 0, events: 0, links: 0 });
  expect(await db.message.count({ where: { businessId: a } })).toBe(5);
});

it("reutiliza la ficha y la oportunidad manual sin revertir su cierre ni cambiar su nombre", async () => {
  const input = { businessId: a, requestKey: crypto.randomUUID(), action: "create" as const, name: "Luz Elena", phone: "+526620000000", productId: jacket.id, origin: "Mostrador" as const, note: "Llamar" };
  const id = await recordContact(ana(), input);
  const { updatedAt } = await db.opportunity.findUniqueOrThrow({ where: { id } });
  await recordContact(ana(), { businessId: a, requestKey: crypto.randomUUID(), action: "update", id, version: updatedAt.toISOString(), status: "Perdida", note: "Muy caro" });
  await receive("PZ-AAAAAAAAAA");
  expect(await crm()).toEqual({ customers: 1, opportunities: 1, events: 2, links: 1 });
  expect(await db.opportunity.findUniqueOrThrow({ where: { id }, include: { customer: true } })).toMatchObject({ status: "Perdida", lossReason: "Muy caro", customer: { name: "Luz Elena" } });
});

it("vincula a mano una vez, solo en la tienda activa y con una pieza disponible", async () => {
  await receive("¿Todavía tienes la chamarra?");
  const { id: conversationId } = await db.conversation.findFirstOrThrow({ where: { businessId: a } });
  const link = (extra: object = {}, type?: string) => POST(json("/api/mensajes/consulta", "POST", { businessId: a, conversationId, productId: jacket.id, ...extra }, type));
  expect((await Promise.all([link(), link()])).map(r => r.status)).toEqual([200, 200]);
  expect(await crm()).toEqual({ customers: 1, opportunities: 1, events: 1, links: 1 });
  expect((await link({ productId: other.id })).status).toBe(409);
  expect((await link({ productId: "x" })).status).toBe(422);
  expect((await link({}, "text/plain")).status).toBe(415);
  auth.mockResolvedValue({ id: "beto", name: "Beto", businessId: b });
  expect((await link()).status).toBe(403);
  expect((await link({ businessId: b, productId: other.id })).status).toBe(409);
  auth.mockResolvedValue(null);
  expect((await link()).status).toBe(401);
  expect(await crm(b)).toEqual({ customers: 0, opportunities: 0, events: 0, links: 0 });
});

it("explica que falta el teléfono en lugar de crear una ficha incompleta", async () => {
  await receive("Hola", { phone: null });
  const { id: conversationId } = await db.conversation.findFirstOrThrow({ where: { businessId: a } });
  const response = await POST(json("/api/mensajes/consulta", "POST", { businessId: a, conversationId, productId: jacket.id }));
  expect([response.status, (await response.json()).error]).toEqual([409, expect.stringContaining("teléfono")]);
  expect(await crm()).toEqual({ customers: 0, opportunities: 0, events: 0, links: 0 });
});

it("publica solo los datos validados de la tienda activa y permite retirarlos", async () => {
  const profile = { businessId: a, whatsapp: "662 123 4567", hours: "9 a 6", location: "", delivery: "", payment: "", reservations: "" };
  const save = (extra: object = {}) => PUT(json("/api/negocios/perfil", "PUT", { ...profile, ...extra }));
  expect((await save()).status).toBe(200);
  const read = () => db.businessProfile.findUnique({ where: { businessId: a } });
  expect(await read()).toMatchObject({ whatsapp: "+526621234567", hours: "9 a 6", location: null });
  for (const wrong of [{ whatsapp: "123" }, { hours: "a".repeat(301) }, { slug: "x" }]) expect((await save(wrong)).status).toBe(422);
  expect((await save({ businessId: b })).status).toBe(403);
  expect((await save({ whatsapp: "", hours: "" })).status).toBe(200);
  expect(await read()).toMatchObject({ whatsapp: null, hours: null });
  auth.mockResolvedValue(null);
  expect((await save()).status).toBe(401);
  expect(await db.businessProfile.count({ where: { businessId: b } })).toBe(0);
});

it("reconoce una baja solo si el mensaje no dice otra cosa", () => {
  for (const body of ["BAJA", "baja.", "Stop", "Dame de baja por favor", "Ya no me escriban", "no me manden más mensajes", "No me contacten más, gracias"]) expect(asksToStop(body), body).toBe(true);
  for (const body of [null, "", "¿La baja de precio aplica?", "no me des de baja", "La talla baja me queda", "alto", "Ya no me interesa", "No me mandes foto de esa, de la otra sí"]) expect(asksToStop(body), String(body)).toBe(false);
});

it("la baja escrita retira seguimientos, bloquea respuestas y no afecta a la otra tienda", async () => {
  const id = await recordContact(ana(), { businessId: a, requestKey: crypto.randomUUID(), action: "create", name: "Luz", phone: "+526620000000", productId: jacket.id, origin: "Mostrador", note: "Llamar" });
  const { customerId } = await db.opportunity.findUniqueOrThrow({ where: { id } });
  const consent = (purpose: "Seguimiento" | "Promociones") => recordContact(ana(), { businessId: a, requestKey: crypto.randomUUID(), action: "consent", customerId, purpose, granted: true, source: "Mostrador", previousId: null });
  await consent("Seguimiento"); await consent("Promociones");
  const { updatedAt } = await db.opportunity.findUniqueOrThrow({ where: { id } });
  await recordContact(ana(), { businessId: a, requestKey: crypto.randomUUID(), action: "update", id, version: updatedAt.toISOString(), status: "Seguimiento pendiente", note: "Llamar", dueOn: dayKey(new Date(), 1) });
  const twin = await db.customer.create({ data: { businessId: b, name: "Luz", phone: "+526620000000" } });
  const latest = async () => (await listOpportunities(a))[0].customer.consents.slice(0, 2).map(c => [c.purpose, c.granted, c.source, c.owner]);
  // Un evento anterior al permiso no lo cancela.
  await receive("BAJA", { sentAt: new Date(Date.now() - 3_600_000) });
  expect((await latest()).every(([, granted]) => granted)).toBe(true);
  await Promise.all([1, 2].map(() => receive("Baja", { externalId: "baja" })));
  await receive("BAJA");
  expect(await latest()).toEqual([["Promociones", false, "WhatsApp", "Cliente por WhatsApp"], ["Seguimiento", false, "WhatsApp", "Cliente por WhatsApp"]]);
  expect(await db.customerConsent.count({ where: { businessId: a } })).toBe(4);
  expect(await db.followUp.count({ where: { businessId: a } })).toBe(0);
  expect(await db.opportunity.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "Contactada", nextAction: null });
  await db.messagingChannel.updateMany({ where: { businessId: a }, data: { sendingEnabled: true } });
  const conversation = await db.conversation.findFirstOrThrow({ where: { businessId: a } });
  expect((await getConversation(a, conversation.id))?.blocked).toContain("baja");
  expect(await db.customerConsent.count({ where: { customerId: twin.id } })).toBe(0);
});

it("conserva la baja de quien todavía no estaba registrado", async () => {
  await receive("STOP");
  const customer = await db.customer.findFirstOrThrow({ where: { businessId: a }, include: { consents: true, opportunities: true } });
  expect(customer).toMatchObject({ name: "Luz", phone: "+526620000000", opportunities: [] });
  expect(customer.consents.map(c => c.granted)).toEqual([false, false]);
});

it("ordena lo pendiente por la ventana de 24 horas y descarta lo contestado", async () => {
  const now = Date.now(), hour = 3_600_000;
  const from = (externalUserId: string, hours: number) => receive("Hola", { externalUserId, name: externalUserId, phone: null, sentAt: new Date(now - hours * hour) });
  await from("vencida", 30); await from("reciente", 1); await from("urgente", 22.5); await from("contestada", 2); await from("olvidada", 24 * 8);
  const answered = await db.conversation.findFirstOrThrow({ where: { businessId: a, externalUserId: "contestada" } });
  const reply = (status: string) => db.message.create({ data: { businessId: a, channelId: answered.channelId, conversationId: answered.id, direction: "saliente", status, body: "Sí", sentAt: new Date(now - hour) } });
  await reply("rechazado");
  expect((await pendingReplies(a, 3, now))).toMatchObject({ total: 4, rows: [{ title: "urgente", hoursLeft: 1 }, { title: "contestada", hoursLeft: 22 }, { title: "reciente", hoursLeft: 23 }] });
  await reply("aceptado");
  expect((await pendingReplies(a, 9, now)).rows).toMatchObject([{ title: "urgente" }, { title: "reciente" }, { title: "vencida", hoursLeft: null }]);
  await receive("BAJA", { externalUserId: "urgente", name: "urgente", sentAt: new Date(now) });
  expect((await pendingReplies(a, 9, now)).rows).toMatchObject([{ title: "reciente" }, { title: "vencida" }]);
  expect(await pendingReplies(b, 3, now)).toEqual({ total: 0, rows: [] });
});
