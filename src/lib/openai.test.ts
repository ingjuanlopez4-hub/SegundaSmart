import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as publish } from "@/app/api/ai/publicacion/route";
import { POST as suggest } from "@/app/api/ai/sugerir/route";
import { db } from "./db";

const mocks = vi.hoisted(() => ({ user: vi.fn(), provider: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireApiUser: mocks.user }));
let a: string, b: string, productId: string;
const post = (route: typeof suggest, body: object) => route(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) })).then(r => r.json());
const draft = () => post(suggest, { name: "Chamarra", category: "Ropa", condition: "Buen estado", cost: "100" });

beforeEach(async () => {
  vi.stubGlobal("fetch", mocks.provider);
  vi.stubEnv("OPENAI_API_KEY", "ficticia");
  vi.stubEnv("AI_DAILY_LIMIT", "3");
  mocks.provider.mockReset().mockImplementation(async () => Response.json({ usage: { prompt_tokens: 50, completion_tokens: 5 },
    choices: [{ message: { content: JSON.stringify({ description: "Chamarra usada en buen estado", suggestedPrice: 250 }) } }] }));
  a = (await db.business.create({ data: { name: "A", slug: crypto.randomUUID() } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
  productId = (await db.product.create({ data: { businessId: a, reference: "PZ-AAAAAAAAAA", name: "Chamarra", category: "Ropa", condition: "Buen estado", description: "Talla M con cierre", photoPath: "/x.jpg", costCents: 1, priceCents: 35000 } })).id;
  mocks.user.mockResolvedValue({ id: "ana", businessId: a });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});

it("altas y publicaciones comparten el límite diario de cada tienda", async () => {
  const results = await Promise.all([draft(), draft(), draft(), draft(), post(publish, { productId, channel: "WhatsApp" })]);
  expect(mocks.provider).toHaveBeenCalledTimes(3);
  expect(results.filter(r => r.source === "ai").length).toBeLessThanOrEqual(3);
  expect(results.every(r => r.description || r.text)).toBe(true);
  expect(await db.aiCall.aggregate({ where: { businessId: a }, _count: true, _sum: { inputTokens: true } })).toEqual({ _count: 3, _sum: { inputTokens: 150 } });
  mocks.user.mockResolvedValue({ id: "eva", businessId: b });
  expect(await draft()).toMatchObject({ source: "ai", suggestedPrice: "250.00" });
});

it("no llama al proveedor si no puede registrar el consumo", async () => {
  mocks.user.mockResolvedValue({ id: "ana", businessId: "inexistente" });
  expect(await draft()).toMatchObject({ source: "local" });
  expect(mocks.provider).not.toHaveBeenCalled();
});
