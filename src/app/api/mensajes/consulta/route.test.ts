import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { askUrl } from "@/lib/business-profile";
import { listOpportunities, recordContact } from "@/lib/crm";
import { db } from "@/lib/db";
import { receiveMessage } from "@/lib/messaging";
import { getConversation } from "@/lib/messaging/inbox";
import { mentionsIn } from "@/lib/messaging/inquiry";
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
