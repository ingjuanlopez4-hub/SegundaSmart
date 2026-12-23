import { afterAll, it, expect, vi } from "vitest";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import { POST } from "./route";
const jobs = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (job: () => Promise<void>) => jobs.push(job),
}));
const send = (body: object) =>
  POST(
    new Request("http://localhost/api/auth/recuperar", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.$disconnect();
});
it("responde igual para cualquier correo, rechaza alteraciones y revoca sesiones al cambiar la contraseña", async () => {
  vi.stubEnv("RESEND_API_KEY", "test")
    .stubEnv("RECOVERY_FROM", "test@example.org")
    .stubEnv("RECOVERY_SECRET", crypto.randomUUID())
    .stubEnv("APP_URL", "https://example.org");
  const mail = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", mail);
  const email = crypto.randomUUID() + "@example.org";
  const user = await db.user.create({
    data: {
      name: "Prueba",
      email,
      passwordHash: "old",
      business: { create: { name: "Test", slug: crypto.randomUUID() } },
      sessions: {
        create: Array.from({ length: 2 }, () => ({
          tokenHash: crypto.randomUUID(),
          expiresAt: new Date(Date.now() + 60000),
        })),
      },
    },
  });
  const a = await send({ email }),
    b = await send({ email: "missing@example.org" });
  expect(a.status).toBe(200);
  expect(b.status).toBe(200);
  expect(await a.text()).toEqual(await b.text());
  await Promise.all(jobs.map((job) => job()));
  expect(mail).toHaveBeenCalledTimes(1);
  const token = JSON.parse(mail.mock.calls[0][1].body).text.split("#")[1];
  const password = "clave-de-prueba";
  expect((await send({ token: token + "a", password })).status).toBe(400);
  expect(await db.session.count({ where: { userId: user.id } })).toBe(2);
  expect((await send({ token, password })).status).toBe(200);
  expect((await send({ token, password })).status).toBe(400);
  expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  expect(
    await verifyPassword(
      password,
      (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
        .passwordHash,
    ),
  ).toBe(true);
});
