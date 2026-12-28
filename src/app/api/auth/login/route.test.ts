import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { allowAttempt } from "@/lib/attempts";
import { hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { POST as register } from "../register/route";
import { POST } from "./route";

const jar = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
let email: string, businessId: string;
const login = (password: string, ip = "203.0.113.1", to = email) => POST(new Request("http://localhost/api/auth/login", { method: "POST",
  headers: { "x-forwarded-for": ip + ", 10.0.0.1" }, body: JSON.stringify({ email: to, password }) }));

beforeEach(async () => {
  jar.set.mockReset();
  await db.attempt.deleteMany();
  email = crypto.randomUUID() + "@example.com";
  businessId = (await db.business.create({ data: { name: "A", slug: crypto.randomUUID(), users: { create: { name: "Ana", email, passwordHash: await hashPassword("clave-correcta-1") } } } })).id;
});
afterEach(async () => {
  await db.attempt.deleteMany();
  await db.business.deleteMany({ where: { id: businessId } });
});

it("detiene la fuerza bruta aunque los intentos sean simultáneos y al final acierten", async () => {
  const codes = (await Promise.all(Array.from({ length: 14 }, () => login("incorrecta-1")))).map(r => r.status);
  expect(codes.filter(code => code === 401)).toHaveLength(10);
  expect(codes.filter(code => code === 429)).toHaveLength(4);
  expect((await login("clave-correcta-1")).status).toBe(429);
  expect(jar.set).not.toHaveBeenCalled();
  // El dueño entra desde otra conexión y su acceso no libera la conexión bloqueada.
  expect((await login("clave-correcta-1", "203.0.113.2")).status).toBe(200);
  expect((await login("clave-correcta-1")).status).toBe(429);
  await db.attempt.updateMany({ data: { expiresAt: Date.now() - 1 } });
  expect((await login("clave-correcta-1")).status).toBe(200);
});

it("acertar reinicia la cuenta y no revela si el correo existe", async () => {
  for (let n = 0; n < 9; n++) await login("incorrecta-1");
  expect((await login("clave-correcta-1")).status).toBe(200);
  const known = await login("incorrecta-1"), unknown = await login("incorrecta-1", "203.0.113.1", "nadie@example.com");
  expect([known.status, unknown.status]).toEqual([401, 401]);
  expect(await known.json()).toEqual(await unknown.json());
});

it("limita una cuenta atacada desde muchas conexiones y no guarda correos ni direcciones", async () => {
  await db.attempt.deleteMany();
  for (let n = 0; n < 60; n++) expect(await allowAttempt([{ key: ["acceso", email], max: 60 }])).toBe(true);
  expect((await login("clave-correcta-1", "203.0.113.99")).status).toBe(429);
  expect((await db.attempt.findMany()).map(row => row.key).join(" ")).not.toMatch(/example|203\.0/);
});

it("limita los registros por conexión", async () => {
  for (let n = 0; n < 20; n++) await allowAttempt([{ key: ["registro", "203.0.113.7"], max: 20 }]);
  const response = await register(new Request("http://localhost/api/auth/register", { method: "POST", headers: { "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify({ name: "Eva", businessName: "Bazar", email: "x" + email, password: "clave-ficticia-1" }) }));
  expect(response.status).toBe(429);
  expect(await db.user.count({ where: { email: "x" + email } })).toBe(0);
});
