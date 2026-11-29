import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const cookie = vi.hoisted(() => ({ token: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (cookie.token ? { value: cookie.token } : undefined),
    set: (_name: string, value: string) => {
      cookie.token = value;
    },
  }),
}));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});

import { db } from "@/lib/db";
import { clientIp, consumeRateLimit, rateLimits } from "./rate-limit";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as suggest } from "@/app/api/ai/sugerir/route";

const rule = { limit: 3, windowMs: 60_000 };
const account = { name: "QA", businessName: "Negocio QA", email: "qa@example.test", password: "Local-password-QA!" };

function post(path: string, data: unknown, ip = "203.0.113.1") {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` },
    body: JSON.stringify(data),
  });
}

beforeEach(async () => {
  cookie.token = "";
  await db.sale.deleteMany();
  await db.product.deleteMany();
  await db.session.deleteMany();
  await db.businessOwnership.deleteMany();
  await db.user.deleteMany();
  await db.business.deleteMany();
  await db.rateLimit.deleteMany();
});
afterAll(() => db.$disconnect());

describe("consumeRateLimit", () => {
  it("permite hasta el límite, bloquea después y reinicia al vencer la ventana", async () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i += 1) expect((await consumeRateLimit("t", "a", rule, now)).allowed).toBe(true);
    expect(await consumeRateLimit("t", "a", rule, now + 30_000)).toEqual({ allowed: false, retryAfterSeconds: 30 });
    expect((await consumeRateLimit("t", "b", rule, now)).allowed).toBe(true);
    expect((await consumeRateLimit("u", "a", rule, now)).allowed).toBe(true);
    expect((await consumeRateLimit("t", "a", rule, now + 60_000)).allowed).toBe(true);
  });

  it("cuenta cada intento de una ráfaga concurrente sin dejar pasar de más", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => consumeRateLimit("t", "burst", rule)));
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
  });

  it("no guarda IP ni identificadores en claro", async () => {
    await consumeRateLimit("login-email", "qa@example.test", rule);
    const [row] = await db.rateLimit.findMany();
    expect(row.key).toMatch(/^[0-9a-f]{64}$/);
  });

  it("toma la IP del proxy: x-real-ip, luego el primer x-forwarded-for", () => {
    expect(
      clientIp(new Request("http://x", { headers: { "x-real-ip": "198.51.100.7", "x-forwarded-for": "1.1.1.1" } })),
    ).toBe("198.51.100.7");
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": " 198.51.100.8 , 10.0.0.1" } }))).toBe(
      "198.51.100.8",
    );
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});

describe("límites en rutas", () => {
  it("login: bloquea por correo aunque cambie la IP, con 429 y Retry-After", async () => {
    expect((await register(post("/api/auth/register", account))).status).toBe(201);
    const wrong = { email: account.email, password: "incorrecta-123" };
    for (let i = 0; i < rateLimits.loginEmail.limit; i += 1) {
      expect((await login(post("/api/auth/login", wrong, `198.51.100.${i}`))).status).toBe(401);
    }
    const blocked = await login(post("/api/auth/login", { ...wrong, password: account.password }, "198.51.100.200"));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await blocked.json()).error).toMatch(/Demasiados intentos/);
  });

  it("login: un acceso correcto reinicia el contador del correo", async () => {
    expect((await register(post("/api/auth/register", account))).status).toBe(201);
    const wrong = { email: account.email, password: "incorrecta-123" };
    for (let i = 0; i < rateLimits.loginEmail.limit - 1; i += 1)
      await login(post("/api/auth/login", wrong, `198.51.100.${i}`));
    expect((await login(post("/api/auth/login", account, "198.51.100.100"))).status).toBe(200);
    for (let i = 0; i < rateLimits.loginEmail.limit - 1; i += 1) {
      expect((await login(post("/api/auth/login", wrong, `198.51.100.${i}`))).status).toBe(401);
    }
  });

  it("login: bloquea por IP aunque cambie el correo", async () => {
    for (let i = 0; i < rateLimits.loginIp.limit; i += 1) {
      expect((await login(post("/api/auth/login", { email: `nadie${i}@example.test`, password: "x" }))).status).toBe(
        401,
      );
    }
    expect((await login(post("/api/auth/login", { email: "otro@example.test", password: "x" }))).status).toBe(429);
    expect(
      (await login(post("/api/auth/login", { email: "otro@example.test", password: "x" }, "203.0.113.99"))).status,
    ).toBe(401);
  });

  it("registro: limita cuentas nuevas por IP", async () => {
    for (let i = 0; i < rateLimits.registerIp.limit; i += 1) {
      expect((await register(post("/api/auth/register", { ...account, email: `qa${i}@example.test` }))).status).toBe(
        201,
      );
    }
    const blocked = await register(post("/api/auth/register", { ...account, email: "extra@example.test" }));
    expect(blocked.status).toBe(429);
    expect(await db.user.count()).toBe(rateLimits.registerIp.limit);
  });

  it("IA: limita sugerencias por usuario, no por sesión ni IP", async () => {
    expect((await register(post("/api/auth/register", account))).status).toBe(201);
    const input = { name: "Silla de madera", category: "Hogar", condition: "Buen estado", cost: "100" };
    for (let i = 0; i < rateLimits.aiUser.limit; i += 1) {
      expect((await suggest(post("/api/ai/sugerir", input, `198.51.100.${i}`))).status).toBe(200);
    }
    expect((await suggest(post("/api/ai/sugerir", input, "198.51.100.250"))).status).toBe(429);
  });
});
