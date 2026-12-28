import { countDueFollowUps, countFollowUps, nextFollowUps } from "@/lib/follow-ups";
import { dayKey } from "@/lib/report-day";
import { POST as reserve } from "../apartados/route";
import { getDeals, resultRange, summarize } from "@/lib/results";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { listOpportunities } from "@/lib/crm";
import { registerSale } from "@/lib/sales";
import { POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
const user = (businessId: string) => ({ businessId, id: businessId, name: "Responsable" });
let a: string, b: string, one: string, two: string, foreign: string;

beforeEach(async () => {
  async function shop() {
    const { id } = await db.business.create({ data: { name: "Bazar", slug: crypto.randomUUID() } });
    return id;
  }
  async function piece(businessId: string) {
    const { id } = await db.product.create({ data: { businessId, name: "Chamarra", reference: crypto.randomUUID(),
      condition: "Buen estado", category: "Ropa", description: "Negra talla M", photoPath: "/test.jpg",
      costCents: 20000, priceCents: 35025 } });
    return id;
  }
  a = await shop();
  b = await shop();
  one = await piece(a);
  two = await piece(a);
  foreign = await piece(b);
  auth.mockResolvedValue(user(a));
});
afterEach(async () => {
  const businessId = { in: [a,b] };
  await db.customer.deleteMany({ where: { businessId } });
  await db.sale.deleteMany({ where: { businessId } });
  await db.business.deleteMany({ where: { id: businessId } });
});
function send(data: object) {
  return POST(new Request("http://localhost/api/clientes", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ businessId: a, requestKey: crypto.randomUUID(), ...data }),
  }));
}
function create(extra: object = {}) {
  return send({ action: "create", productId: one, name: "Luz", phone: "6620000000", origin: "Mostrador", note: "Confirmar talla", ...extra });
}

it("reintenta sin duplicar, agrupa por teléfono y conserva dos intereses", async () => {
  const requestKey = crypto.randomUUID();
  const results = await Promise.all([create({ requestKey }), create({ requestKey })]);
  expect(results.map(r => r.status)).toEqual([200,200]);
  expect((await create({ requestKey, note: "Otro mensaje" })).status).toBe(409);
  expect((await create({ phone: "+52 (662) 000-0000" })).status).toBe(200);
  expect((await create({ name: "Ana" })).status).toBe(409);
  await create({ productId: two });
  const rows = await listOpportunities(a);
  expect(rows).toHaveLength(2);
  expect(rows[0].customerId).toBe(rows[1].customerId);
  expect(rows.find(row => row.productId === one)?.events).toHaveLength(2);
  expect(rows[0].amountCents).toBe(35025);
});

it("rechaza cambios de negocio, datos inventados y operaciones sin sesión", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await create()).status).toBe(401);
  expect((await create({ businessId: b })).status).toBe(403);
  expect((await create({ amountCents: 100 })).status).toBe(422);
  expect((await create({ phone: "123" })).status).toBe(422);
  expect((await create({ productId: foreign })).status).toBe(409);
  expect(await listOpportunities(a)).toEqual([]);
  const { id } = await (await create()).json();
  auth.mockResolvedValue(user(b));
  expect(await listOpportunities(b)).toEqual([]);
  expect((await send({ businessId: b, action: "update", id, status: "Perdida", note: "Precio", version: new Date().toISOString() })).status).toBe(409);
  expect((await create({ businessId: b, productId: foreign, name: "Ana" })).status).toBe(200);
  expect((await listOpportunities(b))[0].customer.name).toBe("Ana");
  expect((await listOpportunities(a))[0].customer.name).toBe("Luz");
});

it("bloquea la captura en apartados y conserva el motivo de pérdida", async () => {
  await db.reservation.create({ data: { productId: two, holder: "Ana", paidCents: 100, version: crypto.randomUUID() } });
  expect((await create({ productId: two })).status).toBe(409);
  await create();
  const [row] = await listOpportunities(a);
  const change = { action: "update", id: row.id, status: "Perdida", note: "Otra talla" };
  expect((await send({ ...change, version: new Date(0).toISOString() })).status).toBe(409);
  expect((await send({ ...change, version: row.updatedAt.toISOString() })).status).toBe(200);
  expect((await create()).status).toBe(409);
  expect((await listOpportunities(a))[0]).toMatchObject({ nextAction: null, lossReason: "Otra talla" });
});

it("vincula una venta verificada una sola vez y mantiene abierta la otra pieza", async () => {
  const { id } = await (await create()).json();
  const other = await (await create({ name: "Ana", phone: "6620000001" })).json();
  await create({ productId: two });
  const sale = await registerSale(db, { businessId: a, productId: one, amountCents: 35000 });
  expect((await create()).status).toBe(409);
  expect((await send({ action: "link", id, saleId: two })).status).toBe(409);
  expect((await send({ action: "link", id, saleId: sale.id })).status).toBe(200);
  expect((await send({ action: "link", id: other.id, saleId: sale.id })).status).toBe(409);
  const rows = await listOpportunities(a);
  expect(rows.filter(row => row.status === "Ganada")).toHaveLength(1);
  expect(rows.find(row => row.productId === two)?.status).toBe("Nueva");
  const period = resultRange({})!;
  expect(summarize(await getDeals(a, period))).toEqual({ total: 35000, linked: 35000, gross: 15000, pending: 0,
    unconfirmed: 0, assisted: { count: 0, net: 0, margin: 0, pending: 0 } });
  expect(await getDeals(b, period)).toEqual([]);
  expect(await db.sale.count({ where: { businessId: a } })).toBe(1);
});

it("exige permiso específico, cancela todos los pendientes y no reactiva por reintento", async () => {
  await create();
  await create({ productId: two });
  const rows = await listOpportunities(a);
  const customerId = rows[0].customerId;
  const permission = { action: "consent", customerId, purpose: "Seguimiento", granted: true,
    source: "Mostrador", previousId: null, requestKey: crypto.randomUUID() };
  const schedule = (row: typeof rows[number]) => send({ action: "update", id: row.id,
    version: row.updatedAt.toISOString(), status: "Seguimiento pendiente", note: "Confirmar talla", dueOn: dayKey() });
  expect((await schedule(rows[0])).status).toBe(409);
  expect((await send({ ...permission, purpose: "Promociones", requestKey: crypto.randomUUID() })).status).toBe(200);
  expect((await schedule(rows[0])).status).toBe(409);
  expect((await send(permission)).status).toBe(200);
  for (const row of rows) expect((await schedule(row)).status).toBe(200);
  const [pending] = await listOpportunities(a);
  const previousId = pending.customer.consents[0].id;
  const revoke = { ...permission, granted: false, previousId, requestKey: crypto.randomUUID() };
  const response = await send(revoke);
  expect(response.status).toBe(200);
  const { rows: changes } = await response.json();
  expect(changes).toHaveLength(2);
  expect(changes[0]).toMatchObject({ customerId, status: "Contactada", nextAction: null, followUp: null });
  expect((await send(revoke)).status).toBe(200);
  expect((await send(permission)).status).toBe(200);
  expect((await send({ ...permission, requestKey: crypto.randomUUID(), previousId })).status).toBe(409);
  expect((await send({ ...revoke, granted: true })).status).toBe(409);
  const refreshed = await listOpportunities(a);
  for (const row of refreshed) {
    expect(row).toMatchObject({ status: "Contactada", nextAction: null });
    expect((await schedule(row)).status).toBe(409);
    expect(row.customer.consents).toMatchObject([
      { granted: false, purpose: "Seguimiento", source: "Mostrador", owner: "Responsable" },
      { granted: true, purpose: "Seguimiento" }, { granted: true, purpose: "Promociones" },
    ]);
  }
  expect((await send({ ...permission, previousId: refreshed[0].customer.consents[0].id,
    requestKey: crypto.randomUUID() })).status).toBe(200);
  expect((await listOpportunities(a)).every(row => row.nextAction === null)).toBe(true);
});

it("aísla permisos por negocio con el mismo teléfono y admite una baja inicial", async () => {
  await create();
  const [row] = await listOpportunities(a);
  const decision = { action: "consent", customerId: row.customerId, purpose: "Seguimiento",
    granted: false, source: "WhatsApp", previousId: null };
  expect((await send({ ...decision, purpose: "Todo" })).status).toBe(422);
  expect((await send({ ...decision, actorId: b })).status).toBe(422);
  expect((await send(decision)).status).toBe(200);
  auth.mockResolvedValue(user(b));
  await create({ businessId: b, productId: foreign });
  expect((await send({ ...decision, businessId: b })).status).toBe(409);
  expect((await listOpportunities(b))[0].customer.consents).toEqual([]);
  expect((await listOpportunities(a))[0].customer.consents).toHaveLength(1);
});

it("no reactiva pendientes anteriores a la migración al conceder el primer permiso", async () => {
  await create();
  const [row] = await listOpportunities(a);
  await db.opportunity.update({ where: { id: row.id }, data: { status: "Seguimiento pendiente" } });
  expect((await send({ action: "consent", customerId: row.customerId, purpose: "Seguimiento",
    source: "Teléfono", granted: true, previousId: null })).status).toBe(200);
  expect((await listOpportunities(a))[0]).toMatchObject({ status: "Contactada", nextAction: null });
});

async function movement(operation: object) {
  const id = crypto.randomUUID();
  const response = await reserve(new Request("http://localhost/api/apartados", {
    method: "POST", body: JSON.stringify({ productId: one, operation: { id, ...operation } }),
  }));
  expect(response.status).toBe(200);
  return id;
}
const opening = { action: "open", holder: "Luz", amount: "100", method: "Efectivo" };

it("confirma solo a la persona elegida, conserva el vínculo al abonar y exige confirmar la venta aparte", async () => {
  const first = await (await create()).json();
  const second = await (await create({ phone: "6620000001" })).json();
  const version = await movement(opening);
  const link = { action: "linkReservation", id: second.id, version, requestKey: crypto.randomUUID() };
  const result = await send(link);
  expect(result.status).toBe(200);
  expect((await result.json()).rows).toHaveLength(2);
  expect((await send(link)).status).toBe(200);
  expect((await send({ ...link, id: first.id, requestKey: crypto.randomUUID() })).status).toBe(409);
  expect(await db.reservation.findUnique({ where: { productId: one } })).toMatchObject({ paidCents: 10000, version });
  expect(await db.reservationEntry.count({ where: { productId: one } })).toBe(1);
  const paid = await movement({ action: "pay", version, amount: "50.25", method: "Efectivo" });
  const rows = await listOpportunities(a);
  expect(rows.find(r => r.id === second.id)?.events).toHaveLength(2);
  expect(rows.find(r => r.id === first.id)?.events).toHaveLength(1);
  expect(rows[0].product.reservation?.link?.opportunityId).toBe(second.id);
  await movement({ action: "pay", version: paid, amount: "200", method: "Transferencia" });
  expect(await db.reservationLink.count({ where: { productId: one } })).toBe(0);
  expect((await listOpportunities(a)).every(row => !row.saleId)).toBe(true);
  expect(await db.sale.findMany({ where: { productId: one } })).toMatchObject([{ amountCents: 35025 }]);
});

it("rechaza otra tienda, otra pieza y versiones canceladas o sustituidas", async () => {
  const { id } = await (await create()).json();
  const other = await (await create({ productId: two })).json();
  const version = await movement(opening);
  const link = { action: "linkReservation", id, version };
  auth.mockResolvedValueOnce(user(b));
  expect((await send({ ...link, businessId: b })).status).toBe(409);
  expect((await send({ ...link, id: other.id })).status).toBe(409);
  expect((await send({ ...link, version: "invalida" })).status).toBe(422);
  expect((await send(link)).status).toBe(200);
  await movement({ action: "cancel", version, refunded: true });
  expect((await send(link)).status).toBe(409);
  const replacement = await movement(opening);
  expect((await send(link)).status).toBe(409);
  expect((await listOpportunities(a)).find(r => r.id === id)?.product.reservation?.link).toBeNull();
  expect((await send({ ...link, version: replacement })).status).toBe(200);
});

it("retira seguimientos al apartar o vender sin reactivarlos al cancelar", async () => {
  await create();
  await create({ productId: two });
  const rows = await listOpportunities(a);
  await send({ action: "consent", customerId: rows[0].customerId, purpose: "Seguimiento",
    granted: true, source: "Mostrador", previousId: null });
  for (const row of rows) {
    expect((await send({ action: "update", id: row.id, version: row.updatedAt.toISOString(),
      status: "Seguimiento pendiente", note: "Revisar talla", dueOn: dayKey() })).status).toBe(200);
  }
  const version = await movement(opening);
  await movement({ action: "cancel", version, refunded: true });
  const after = await listOpportunities(a);
  expect(after.find(r => r.productId === one)).toMatchObject({ status: "Contactada", nextAction: null });
  expect(after.find(r => r.productId === two)?.status).toBe("Seguimiento pendiente");
  await registerSale(db, { businessId: a, productId: two, amountCents: 35025 });
  expect((await listOpportunities(a)).every(r => !r.nextAction && r.status === "Contactada")).toBe(true);
});

it("dos confirmaciones simultáneas dejan un vínculo y un evento", async () => {
  const first = await (await create()).json();
  const second = await (await create({ phone: "6620000001" })).json();
  const version = await movement(opening);
  const responses = await Promise.all([first, second].map(({ id }) =>
    send({ action: "linkReservation", id, version })));
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  const winner = (await responses.find(r => r.ok)!.json()).id;
  const rows = await listOpportunities(a);
  expect(rows[0].product.reservation?.link?.opportunityId).toBe(winner);
  expect(rows.flatMap(r => r.events).filter(e => e.status === "Apartado vinculado")).toHaveLength(1);
});

async function authorized() {
  await create();
  await create({ productId: two });
  const rows = await listOpportunities(a);
  expect((await send({ action: "consent", customerId: rows[0].customerId, purpose: "Seguimiento",
    granted: true, source: "Mostrador", previousId: null })).status).toBe(200);
  return [rows.find(r => r.productId === one)!, rows.find(r => r.productId === two)!];
}
const plan = (row: { id: string; updatedAt: Date }, dueOn?: string, extra: object = {}) => send({ action: "update", id: row.id,
  version: row.updatedAt.toISOString(), status: "Seguimiento pendiente", note: "Confirmar talla", dueOn, ...extra });
const find = async (id: string) => (await listOpportunities(a)).find(r => r.id === id)!;

it("programa dos piezas del mismo contacto con fechas propias, reprograma y conserva el historial", async () => {
  const [first, second] = await authorized();
  const today = dayKey(), later = dayKey(new Date(), 7);
  const requestKey = crypto.randomUUID();
  expect((await plan(first, today, { requestKey })).status).toBe(200);
  expect((await plan(first, today, { requestKey })).status).toBe(200);
  expect((await plan(first, later, { requestKey })).status).toBe(409);
  expect((await plan(second, later)).status).toBe(200);
  expect((await find(first.id)).followUp).toEqual({ dueOn: today });
  expect((await find(second.id)).followUp).toEqual({ dueOn: later });
  expect(await db.followUp.count({ where: { businessId: a } })).toBe(2);
  expect(await countDueFollowUps(db, a, today)).toBe(1);
  expect(await countDueFollowUps(db, a, later)).toBe(2);
  expect(await countFollowUps(db, a)).toBe(2);
  expect((await nextFollowUps(db, a, 3)).map(row => row.opportunityId)).toEqual([first.id, second.id]);
  expect(await nextFollowUps(db, a, 1)).toHaveLength(1);
  expect(await nextFollowUps(db, b, 3)).toEqual([]);
  expect(await countFollowUps(db, b)).toBe(0);
  expect((await plan(await find(first.id), later)).status).toBe(200);
  expect(await countDueFollowUps(db, a, today)).toBe(0);
  expect((await plan(await find(first.id), undefined, { status: "Interesada", note: "Vendrá el sábado" })).status).toBe(200);
  const attended = await find(first.id);
  expect(attended).toMatchObject({ status: "Interesada", followUp: null });
  expect(attended.events.filter(e => e.note.includes("Para el"))).toHaveLength(2);
  expect((await find(second.id)).followUp).toEqual({ dueOn: later });
});

it("rechaza fechas ausentes, inválidas, pasadas o sin seguimiento y a otra tienda", async () => {
  const [row] = await authorized();
  for (const dueOn of [undefined, "", "2027-02-30", "27/12/2026"]) expect((await plan(row, dueOn)).status).toBe(422);
  expect((await plan(row, dayKey(), { status: "Interesada" })).status).toBe(422);
  expect((await plan(row, dayKey(new Date(), -1))).status).toBe(409);
  expect((await plan(row, dayKey(new Date(), 366))).status).toBe(409);
  auth.mockResolvedValue(user(b));
  expect((await plan(row, dayKey())).status).toBe(403);
  expect((await plan(row, dayKey(), { businessId: b })).status).toBe(409);
  expect(await db.followUp.count({ where: { businessId: { in: [a, b] } } })).toBe(0);
  auth.mockResolvedValue(user(a));
  expect((await plan(row, dayKey())).status).toBe(200);
  expect(await countDueFollowUps(db, b, dayKey())).toBe(0);
});

it("dos programaciones simultáneas dejan una fecha y un evento", async () => {
  const [row] = await authorized();
  const days = [dayKey(), dayKey(new Date(), 1)];
  const responses = await Promise.all(days.map(day => plan(row, day)));
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  const current = await find(row.id);
  expect(current.followUp?.dueOn).toBe(days[responses.findIndex(r => r.ok)]);
  expect(current.events.filter(e => e.status === "Seguimiento pendiente")).toHaveLength(1);
});

it.each(["baja", "apartado", "venta", "cierre"])("retira la fecha por %s y solo donde corresponde", async reason => {
  const [first, second] = await authorized();
  for (const row of [first, second]) expect((await plan(row, dayKey())).status).toBe(200);
  const row = await find(first.id);
  if (reason === "baja") expect((await send({ action: "consent", customerId: row.customerId, purpose: "Seguimiento",
    granted: false, source: "Teléfono", previousId: row.customer.consents[0].id })).status).toBe(200);
  if (reason === "apartado") {
    const version = await movement(opening);
    await movement({ action: "cancel", version, refunded: true });
  }
  if (reason === "venta") await registerSale(db, { businessId: a, productId: one, amountCents: 35025 });
  if (reason === "cierre") expect((await plan(row, undefined, { status: "Perdida", note: "Otra talla" })).status).toBe(200);
  expect(await find(first.id)).toMatchObject({ followUp: null, nextAction: null });
  expect((await find(second.id)).followUp).toEqual(reason === "baja" ? null : { dueOn: dayKey() });
  expect(await countDueFollowUps(db, a, dayKey())).toBe(reason === "baja" ? 0 : 1);
  expect((await nextFollowUps(db, a, 3)).map(row => row.opportunityId)).toEqual(reason === "baja" ? [] : [second.id]);
});

it("guarda una preferencia por categoría sin duplicar, conceder permiso ni cruzar tiendas", async () => {
  await create();
  await create({ productId: two });
  const [{ customerId }] = await listOpportunities(a);
  const interest = { action: "interest", customerId, category: "Ropa", detail: "Talla M", budget: "350.25" };
  expect((await Promise.all([send(interest), send(interest)])).map(r => r.status)).toEqual([200, 200]);
  const replaced = await send({ ...interest, category: " ROPÁ ", detail: "", budget: "" });
  const { rows } = await replaced.json();
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(row.customer.interests).toEqual([
    { categoryKey: "ropa", category: "ROPÁ", detail: null, maxCents: null },
  ]);
  expect((await send(interest)).status).toBe(200);
  expect((await listOpportunities(a))[0].customer).toMatchObject({ consents: [], interests: [{ maxCents: 35025, detail: "Talla M" }] });
  for (const wrong of [{ budget: "0" }, { budget: "-5" }, { budget: "1.234" }, { budget: "1000000.01" }, { category: " " }, { category: "´´´" }, { owner: "Otra" }])
    expect((await send({ ...interest, ...wrong })).status).toBe(422);
  auth.mockResolvedValue(user(b));
  for (const action of [interest, { action: "removeInterest", customerId, category: "Ropa" }]) {
    expect((await send(action)).status).toBe(403);
    expect((await send({ ...action, businessId: b })).status).toBe(409);
  }
  auth.mockResolvedValueOnce(null);
  expect((await send(interest)).status).toBe(401);
  auth.mockResolvedValue(user(a));
  expect(await db.customerInterest.count({ where: { customerId } })).toBe(1);
  const remove = { action: "removeInterest", customerId, category: "ropa" };
  for (let i = 0; i < 2; i += 1) expect((await send(remove)).status).toBe(200);
  expect(await db.customerInterest.count({ where: { customerId } })).toBe(0);
});

it("limita las preferencias y permite editar al llegar al máximo", async () => {
  await create();
  const [{ customerId }] = await listOpportunities(a);
  const save = (category: string) => send({ action: "interest", customerId, category, detail: "", budget: "" });
  for (let i = 0; i < 10; i += 1) expect((await save("Categoría " + i)).status).toBe(200);
  expect((await save("Otra")).status).toBe(409);
  expect((await save("categoria 3")).status).toBe(200);
  expect(await db.customerInterest.count({ where: { customerId } })).toBe(10);
});

it("agrupa formatos internacionales por tienda sin mezclar historiales", async () => {
  const phone = "+12025550123";
  const requestKey = crypto.randomUUID();
  expect((await create({ phone: "+1 (202) 555-0123", requestKey })).status).toBe(200);
  expect((await create({ phone, requestKey })).status).toBe(200);
  expect((await create({ phone, productId: two })).status).toBe(200);
  const rows = await listOpportunities(a);
  expect(rows).toHaveLength(2);
  expect(rows[0].customerId).toBe(rows[1].customerId);
  expect(rows.flatMap(r => r.events)).toHaveLength(2);
  auth.mockResolvedValue(user(b));
  expect((await create({ businessId: b, productId: foreign, name: "Ana", phone })).status).toBe(200);
  const other = await listOpportunities(b);
  expect(other).toMatchObject([{ customer: { phone, name: "Ana" }, productId: foreign }]);
  expect(other[0].customerId).not.toBe(rows[0].customerId);
  expect((await listOpportunities(a)).map(r => r.customer.name)).toEqual(["Luz", "Luz"]);
});

it("rechaza prefijos desconocidos, números incompletos, extensiones y texto", async () => {
  for (const phone of ["+999123456789", "+1202555", "12025550123", "+12025550123 ext 2", "tel +34612345678", "+52662000000"])
    expect((await create({ phone })).status).toBe(422);
  expect(await listOpportunities(a)).toEqual([]);
});
