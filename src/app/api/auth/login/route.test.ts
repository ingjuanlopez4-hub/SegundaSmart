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
import { hashPassword, verifyLoginPassword } from "@/lib/auth";
import { POST as register } from "../register/route";
import { POST } from "./route";

const account = { name: "QA", businessName: "Tienda", email: "qa@example.test", password: "Local-Login-QA!2026" };
const post = (data: unknown, ip: string) =>
  new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-real-ip": ip },
    body: JSON.stringify(data),
  });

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

async function median(run: () => Promise<unknown>, times = 7) {
  const durations: number[] = [];
  for (let i = 0; i < times; i += 1) {
    const start = performance.now();
    await run();
    durations.push(performance.now() - start);
  }
  return durations.sort((a, b) => a - b)[Math.floor(times / 2)];
}

describe("login sin revelar qué correos existen", () => {
  it("verifyLoginPassword acepta la contraseña correcta y rechaza la incorrecta o un usuario inexistente", async () => {
    const stored = await hashPassword("secreta-123");
    expect(await verifyLoginPassword("secreta-123", stored)).toBe(true);
    expect(await verifyLoginPassword("otra", stored)).toBe(false);
    expect(await verifyLoginPassword("secreta-123", undefined)).toBe(false);
  });

  it("responde igual y tarda lo mismo con un correo inexistente que con una contraseña incorrecta", async () => {
    expect((await register(post(account, "203.0.113.10"))).status).toBe(201);
    const missing = await POST(post({ email: "nadie@example.test", password: "x-1234567" }, "203.0.113.11"));
    const wrong = await POST(post({ email: account.email, password: "x-1234567" }, "203.0.113.12"));
    expect([missing.status, wrong.status]).toEqual([401, 401]);
    expect(await missing.json()).toEqual(await wrong.json());

    await POST(post({ email: "calentar@example.test", password: "x" }, "203.0.113.13")); // builds the dummy hash
    let ip = 20;
    const tMissing = await median(() =>
      POST(post({ email: `nadie${ip}@example.test`, password: "x-1234567" }, `203.0.113.${ip++}`)),
    );
    const tWrong = await median(async () => {
      await db.rateLimit.deleteMany();
      return POST(post({ email: account.email, password: "x-1234567" }, `203.0.113.${ip++}`));
    });
    // Without the dummy hash a missing email skips scrypt and is ~50× faster.
    expect(tMissing / tWrong).toBeGreaterThan(0.4);
    expect(tMissing / tWrong).toBeLessThan(2.5);
  });

  it("un acceso correcto sigue creando la sesión", async () => {
    expect((await register(post(account, "203.0.113.30"))).status).toBe(201);
    cookie.token = "";
    expect((await POST(post({ email: account.email, password: account.password }, "203.0.113.31"))).status).toBe(200);
    expect(cookie.token).not.toBe("");
  });
});
