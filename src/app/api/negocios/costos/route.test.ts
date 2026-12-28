import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { reportPeriod } from "@/lib/monthly-report";
import { PUT } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
let a: string, b: string;
const { current: month } = reportPeriod();
const save = (extra: object = {}, type = "application/json") => PUT(new Request("http://localhost/api", { method: "PUT", headers: { "Content-Type": type },
  body: JSON.stringify({ businessId: a, month, monthly: "599", ai: "12.5", messaging: "0", infrastructure: "0.01", ...extra }) }));
beforeEach(async () => {
  a = (await db.business.create({ data: { name: "A", slug: crypto.randomUUID() } })).id;
  b = (await db.business.create({ data: { name: "B", slug: crypto.randomUUID() } })).id;
  auth.mockResolvedValue({ id: "ana", name: "Ana", businessId: a });
});
afterEach(() => db.business.deleteMany({ where: { id: { in: [a, b] } } }));

it("guarda centavos exactos por mes y reemplaza al corregir", async () => {
  expect((await Promise.all([save(), save()])).map(r => r.status)).toEqual([200, 200]);
  expect(await db.serviceCost.findMany({ where: { businessId: a } })).toMatchObject([{ month, monthlyCents: 59900, aiCents: 1250, messagingCents: 0, infrastructureCents: 1, owner: "Ana" }]);
  expect((await save({ monthly: "0" })).status).toBe(200);
  expect(await db.serviceCost.findMany({ where: { businessId: a } })).toMatchObject([{ monthlyCents: 0 }]);
});

it("rechaza importes, meses, sesiones y tiendas inválidos sin guardar", async () => {
  for (const extra of [{ monthly: "" }, { ai: "-1" }, { messaging: "1.005" }, { infrastructure: "1000000.01" }, { monthly: 5 }, { month: "2099-01" }, { month: "2026-13" }, { otro: "1" }])
    expect((await save(extra)).status, JSON.stringify(extra)).toBe(422);
  expect((await save({ businessId: b })).status).toBe(403);
  expect((await save({}, "text/plain")).status).toBe(415);
  auth.mockResolvedValue(null);
  expect((await save()).status).toBe(401);
  expect(await db.serviceCost.count({ where: { businessId: { in: [a, b] } } })).toBe(0);
});
