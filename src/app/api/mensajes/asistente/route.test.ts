import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { receiveMessage } from "@/lib/messaging";
import { assistantStatus, redact } from "@/lib/messaging/reader";
import { dailyLimit } from "@/lib/openai";
import { POST } from "../borrador/route";
import { PATCH } from "./route";

const mocks = vi.hoisted(() => ({ user: vi.fn(), provider: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireApiUser: mocks.user }));
let a: string, b: string, conversationId: string;
const channel = () => "canal-" + a;
const receive = (body: string, externalUserId = "persona") => receiveMessage("simulado", { channelExternalId: channel(), externalId: crypto.randomUUID(), externalUserId,
  phone: "+526620000000", name: "Luz Privada", body, sentAt: new Date() });
const request = (body: object) => new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const enable = (extra: object = {}) => PATCH(request({ businessId: a, readsMessages: true, ...extra }));
const suggest = async () => (await POST(request({ businessId: a, conversationId }))).json() as Promise<{ body: string; source: string; notices: string[] }>;
const answer = (content: unknown, init?: ResponseInit) => mocks.provider.mockImplementation(async () => Response.json({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }],
  usage: { prompt_tokens: 100, completion_tokens: 10 } }, init));

beforeEach(async () => {
  vi.stubGlobal("fetch", mocks.provider);
  vi.stubEnv("OPENAI_API_KEY", "ficticia");
  vi.stubEnv("AI_DAILY_LIMIT", "");
  mocks.provider.mockReset();
  a = (await db.business.create({ data: { name: "A", slug: crypto.randomUUID() } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
  await db.messagingChannel.create({ data: { businessId: a, provider: "simulado", externalId: channel(), sendingEnabled: true } });
  await db.product.create({ data: { businessId: a, reference: "PZ-AAAAAAAAAA", name: "Chamarra negra", category: "Ropa", condition: "Buen estado", description: "Talla M", photoPath: "/x.jpg", costCents: 12345, priceCents: 35000 } });
  mocks.user.mockResolvedValue({ id: "ana", name: "Ana", businessId: a });
  await receive("¿Aún está la chaqueta oscura? Mi cel 662 000 0000 o luz@example.com https://x.example/a");
  conversationId = (await db.conversation.findFirstOrThrow({ where: { businessId: a } })).id;
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

it("no envía nada al proveedor hasta que la tienda lo activa", async () => {
  expect(await suggest()).toMatchObject({ source: "reglas", body: expect.stringContaining("¿Qué pieza te interesa?") });
  expect(mocks.provider).not.toHaveBeenCalled();
  expect((await enable({ businessId: b })).status).toBe(403);
  vi.stubEnv("OPENAI_API_KEY", "");
  expect((await enable()).status).toBe(409);
  expect((await enable({ readsMessages: false })).status).toBe(200);
  mocks.user.mockResolvedValue(null);
  expect((await enable()).status).toBe(401);
  expect(await db.assistantSettings.count({ where: { businessId: a, readsMessages: true } })).toBe(0);
});

it("la IA identifica la pieza y el servidor escribe precio y texto", async () => {
  await enable();
  answer({ topics: ["disponibilidad", "vender_todo"], words: ["chamarra", "negra"], body: "Cuesta $1 y ya es tuya" });
  const draft = await suggest();
  expect(draft.source).toBe("ia");
  expect(draft.body).toContain("Chamarra negra (PZ-AAAAAAAAAA) está disponible en $350.00 MXN.");
  expect(draft.body).not.toMatch(/\$1 |tuya/);
  const sent = String(mocks.provider.mock.calls[0][1].body);
  expect(sent).toContain("chaqueta oscura");
  for (const secret of ["662", "luz@", "x.example", "Luz Privada", "123.45", "12345", "350", "ficticia"]) expect(sent).not.toContain(secret);
  expect(await assistantStatus(a)).toMatchObject({ readsMessages: true, calls: 1, failures: 0, tokens: 110 });
  expect(await assistantStatus(b)).toMatchObject({ readsMessages: false, calls: 0, tokens: 0 });
});

it("no puede ocultar que pidieron un descuento o una persona", async () => {
  await enable();
  await receive("¿Me haces descuento? Quiero hablar con una persona");
  answer({ topics: [], words: ["chamarra"] });
  expect((await suggest()).notices).toHaveLength(2);
});

it.each([["caída", null], ["HTTP 503", { status: 503 }], ["JSON inválido", "no es json"], ["forma inesperada", { topics: "todo" }]])("sigue funcionando con reglas ante %s", async (name, content) => {
  await enable();
  await receive("PZ-AAAAAAAAAA");
  if (name === "caída") mocks.provider.mockRejectedValue(new Error("red"));
  else if (name === "HTTP 503") answer({}, content as ResponseInit);
  else answer(content);
  expect(await suggest()).toMatchObject({ source: "reglas", body: expect.stringContaining("$350.00 MXN") });
  expect(await assistantStatus(a)).toMatchObject({ calls: 1, failures: 1 });
});

it("respeta el límite diario por tienda aunque pidan a la vez", async () => {
  await enable();
  vi.stubEnv("AI_DAILY_LIMIT", "2");
  answer({ topics: [], words: ["chamarra"] });
  await db.aiCall.create({ data: { businessId: a, model: "x", ok: true, createdAt: new Date(Date.now() - 2 * 86_400_000) } });
  const drafts = await Promise.all([suggest(), suggest(), suggest(), suggest()]);
  expect(mocks.provider).toHaveBeenCalledTimes(2);
  expect(drafts.map(d => d.source).sort()).toEqual(["ia", "ia", "reglas", "reglas"]);
  expect([dailyLimit("0"), dailyLimit("-1"), dailyLimit("x"), dailyLimit("")]).toEqual([0, 0, 0, 100]);
});

it("oculta datos de contacto antes de salir", () => {
  expect(redact("Soy +52 (662) 123-4567, a@b.mx, talla 28 por $350 https://t.example/x")).toBe("Soy [número], [correo] talla 28 por $350 [enlace]");
  for (const phone of ["6621234567", "(662) 123 4567", "+1 (520) 555-0100", "662.123.45.67", "52 1 662 - 123 - 4567"]) expect(redact(phone)).toBe("[número]");
});
