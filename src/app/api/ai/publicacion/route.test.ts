import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { channels, template } from "@/lib/publication";

const mocks = vi.hoisted(() => ({ user: vi.fn(), find: vi.fn(), provider: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireApiUser: mocks.user }));
const calls = vi.hoisted(() => ({ aiCall: { create: async () => ({ id: "llamada" }), count: async () => 1, update: async () => null } }));
vi.mock("@/lib/db", () => ({ db: { product: { findFirst: mocks.find }, $transaction: (run: (tx: unknown) => unknown) => run(calls), aiCall: calls.aiCall } }));

const productId = "c123456789012345678901234";
const product = { name: "Chamarra", description: "Mezclilla talla M", category: "Ropa", condition: "Con detalles", defects: "Botón flojo" };
const request = (data: object = {}) => POST(new Request("http://localhost/api/ai/publicacion", {
  method: "POST", body: JSON.stringify({ productId, channel: "WhatsApp", ...data }),
}));
function reply(text: unknown) {
  mocks.provider.mockResolvedValue(Response.json({ choices: [{ message: { content: JSON.stringify({ text }) } }] }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mocks.provider);
  vi.stubEnv("OPENAI_API_KEY", "test");
  mocks.user.mockResolvedValue({ businessId: "privado" });
  mocks.find.mockResolvedValue({ ...product, costCents: 15000, holder: "cliente privado", priceCents: 35000 });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("exige sesión y disponibilidad en el negocio activo", async () => {
  mocks.user.mockResolvedValueOnce(null);
  expect((await request()).status).toBe(401);
  mocks.find.mockResolvedValueOnce(null);
  expect((await request()).status).toBe(409);
  expect(mocks.find).toHaveBeenCalledWith({
    where: { id: productId, businessId: "privado", status: "AVAILABLE", reservation: null },
    select: { name: true, description: true, category: true, condition: true, defects: true },
  });
  expect(mocks.provider).not.toHaveBeenCalled();
});

it.each([{ channel: "otro" }, { productId: "123" }, { description: "texto arbitrario" }, { businessId: "otro" }])("rechaza datos ajenos al contrato %j", async data => {
  expect((await request(data)).status).toBe(422);
  expect(mocks.find).not.toHaveBeenCalled();
});

it.each(channels)("solo envía hechos públicos al generar para %s", async channel => {
  const text = "Chamarra de mezclilla talla M. Pregunta por la pieza.";
  reply(text);
  expect(await (await request({ channel })).json()).toEqual({ text, source: "ai" });
  const { messages } = JSON.parse(mocks.provider.mock.calls[0][1].body);
  expect(messages[0].content).toContain(channel);
  expect(JSON.parse(messages[1].content)).toEqual(product);
});

it.each(["Precio de $200", "https://ejemplo.com", "Compra 2 por 1", "a", null, "a".repeat(601)])("descarta respuestas inválidas o precios inventados", async value => {
  reply(value);
  expect(await (await request()).json()).toEqual(template(product.description, "WhatsApp"));
});

it("mantiene la edición sin clave y ante fallos de red", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  expect((await (await request()).json()).source).toBe("local");
  expect(mocks.provider).not.toHaveBeenCalled();
  vi.stubEnv("OPENAI_API_KEY", "test");
  mocks.provider.mockRejectedValue(new Error("timeout"));
  expect((await (await request()).json()).source).toBe("local");
  expect(new Set(channels.map(channel => template("Prenda", channel).text)).size).toBe(3);
});
