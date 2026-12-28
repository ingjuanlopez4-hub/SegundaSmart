import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { inquiryUrl } from "@/lib/profile-input";
import { GET as dispatch } from "../seguimientos/procesar/route";
import { POST as schedule } from "../mensajes/seguimiento/route";
import { POST as inquire } from "../mensajes/consulta/route";
import { PUT } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
let a: string, b: string;
beforeEach(async () => {
  [a, b] = await Promise.all(["A", "B"].map(async name => (await db.business.create({ data: { name, slug: crypto.randomUUID() } })).id));
  auth.mockResolvedValue({ id: "ana", businessId: a, name: "Ana" });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await db.business.deleteMany({ where: { id: { in: [a, b] } } });
});
const call = (handler: typeof PUT, body: object, type = "application/json") =>
  handler(new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": type }, body: JSON.stringify(body) }));
const form = () => ({ businessId: a, whatsapp: "662 000 0000", hours: " 9 a 18 h ", location: "", delivery: "", payments: "Efectivo", layaway: "",
  attributionDays: "10", service: "600.50", extra: "", baseline: "0" });

it("guarda los ajustes de la tienda activa y permite vaciarlos", async () => {
  expect((await call(PUT, form())).status).toBe(200);
  const read = () => db.businessProfile.findUnique({ where: { businessId: a } });
  expect(await read()).toMatchObject({ whatsapp: "+526620000000", hours: "9 a 18 h", location: null, attributionDays: 10,
    serviceCents: 60050, extraCents: null, baselineMarginCents: 0 });
  expect((await call(PUT, { ...form(), whatsapp: "", service: "" })).status).toBe(200);
  expect(await read()).toMatchObject({ whatsapp: null, serviceCents: null });
  expect(await db.businessProfile.count({ where: { businessId: b } })).toBe(0);
});

it("rechaza sesión ausente, otra tienda y datos inválidos", async () => {
  for (const wrong of [{ whatsapp: "123" }, { service: "-1" }, { service: "1.234" }, { attributionDays: "0" }, { attributionDays: "91" }, { hours: "x".repeat(201) }, { slug: "x" }])
    expect((await call(PUT, { ...form(), ...wrong })).status).toBe(422);
  expect((await call(PUT, form(), "text/plain")).status).toBe(415);
  expect((await call(PUT, { ...form(), businessId: b })).status).toBe(403);
  auth.mockResolvedValue(null);
  for (const handler of [PUT, schedule, inquire]) expect((await call(handler, form())).status).toBe(401);
  expect(await db.businessProfile.count({ where: { businessId: { in: [a, b] } } })).toBe(0);
});

it("arma el enlace público con la referencia que después se reconoce", () => {
  const url = new URL(inquiryUrl("+526620000000", { name: "Mesa & silla", reference: "PZ-1234ABCD", url: "https://t.test/catalogo/a/productos/c1" }));
  expect(url.origin + url.pathname).toBe("https://wa.me/526620000000");
  expect(url.searchParams.get("text")).toContain("Mesa & silla (PZ-1234ABCD)");
});

it("el despacho exige su clave y programar exige que esté activo", async () => {
  const run = (value?: string) => dispatch(new Request("http://localhost/api", { headers: value ? { Authorization: value } : {} }));
  vi.stubEnv("CRON_SECRET", "corta");
  expect((await run("Bearer corta")).status).toBe(503);
  const id = "c" + "a".repeat(24);
  expect((await call(schedule, { businessId: a, conversationId: id, opportunityId: id, requestKey: crypto.randomUUID(), hours: 4, body: "Hola" })).status).toBe(409);
  vi.stubEnv("CRON_SECRET", "clave-de-prueba-larga-0001");
  expect((await run()).status).toBe(401);
  expect((await run("Bearer otra")).status).toBe(401);
  const response = await run("Bearer clave-de-prueba-larga-0001");
  expect([response.status, await response.json()]).toEqual([200, { enviados: 0, cancelados: 0, fallidos: 0, pendientes: 0 }]);
});
