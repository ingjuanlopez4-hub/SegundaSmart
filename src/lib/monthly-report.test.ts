import { PrismaClient } from "@prisma/client";
import { afterAll, expect, it } from "vitest";
import { monthlyReport, reportPeriod, todayRange, todaySales } from "./monthly-report";

const db = new PrismaClient();
afterAll(() => db.$disconnect());
const today = new Date("2027-01-15T18:00:00Z");
const month = (value: string) => reportPeriod(value, today);
const nov = month("2026-11"), dec = month("2026-12"), jan = month("2027-01");
const business = () => db.business.create({ data: { name: "Tienda", slug: crypto.randomUUID() } });
async function product(businessId: string) {
  return db.product.create({ data: {
    businessId, name: "Chamarra", reference: crypto.randomUUID(), category: "Ropa", condition: "Buen estado",
    description: "Prueba", photoPath: "/test.jpg", priceCents: 35000, costCents: 15000,
  } });
}

it("corta meses en Hermosillo, normaliza entradas y respeta años bisiestos", () => {
  expect(new Date(dec.start).toISOString()).toBe("2026-12-01T07:00:00.000Z");
  expect(reportPeriod(undefined, new Date(dec.start - 1)).month).toBe(nov.month);
  expect(dec.next).toBe("2027-01");
  expect(jan.previous).toBe("2026-12");
  expect(jan.next).toBeNull();
  expect(month("2024-02").end - month("2024-02").start).toBe(29 * 86400000);
  for (const invalid of ["2026-13", "2026-2", "2099-10", "abc", ["2026-10"]])
    expect(reportPeriod(invalid, today).month).toBe("2027-01");
});

it("separa ventas, cobros posteriores y devoluciones sin reescribir meses previos", async () => {
  const shop = await business();
  const item = await product(shop.id);
  const sale = await db.sale.create({ data: { productId: item.id, businessId: shop.id, soldAt: new Date(dec.start - 1), amountCents: 32000 } });
  await db.saleMovement.createMany({ data: [
    { id: crypto.randomUUID(), saleId: sale.id, amountCents: 10000, createdAt: new Date(dec.start) },
    { id: crypto.randomUUID(), saleId: sale.id, amountCents: 22000, createdAt: new Date(dec.end - 1) },
    { id: crypto.randomUUID(), saleId: sale.id, amountCents: -5000, createdAt: new Date(dec.end) },
  ] });
  expect(await monthlyReport(db, shop.id, nov)).toMatchObject({ sales: 32000, quantity: 1, gross: 17000, due: 32000, net: 0 });
  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({ sales: 0, quantity: 0, due: 0, net: 32000, refunds: 0 });
  expect(await monthlyReport(db, shop.id, jan)).toMatchObject({ net: -5000, refunds: 5000, due: 0, reimbursed: 5000 });
  const empty = await business();
  const { byMethod, pendingCost, ...totals } = await monthlyReport(db, empty.id, dec);
  expect(Object.values(totals).every(n => n === 0)).toBe(true);
  expect(pendingCost).toEqual({ quantity: 0, sales: 0 });
  expect(byMethod).toEqual({ cash: { quantity: 0, sales: 0 }, transfer: { quantity: 0, sales: 0 }, unrecorded: { quantity: 0, sales: 0 } });
});

it("cuenta solo los movimientos del periodo al liquidar y cancelar apartados", async () => {
  const shop = await business();
  const a = await product(shop.id), b = await product(shop.id);
  for (const [item, amount, action, stamp] of [
    [a, 10000, "open", nov.start], [a, 25000, "pay", dec.start],
    [b, 5000, "open", nov.start], [b, -5000, "cancel", dec.start],
  ] as const) {
    await db.reservationEntry.create({ data: { productId: item.id, id: crypto.randomUUID(), action, amountCents: amount, createdAt: new Date(stamp) } });
  }
  await db.sale.create({ data: { businessId: shop.id, productId: a.id, amountCents: 35000, soldAt: new Date(dec.start) } });
  expect(await monthlyReport(db, shop.id, nov)).toMatchObject({ deposits: 15000, net: 15000, sales: 0, due: 0 });
  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({ sales: 35000, costs: 15000, gross: 20000, net: 20000, deposits: 25000, cancelled: 5000, due: 0 });
});

it("incluye cobros parciales de pacas, fechas en texto y devoluciones", async () => {
  const shop = await business();
  const item = await product(shop.id);
  const lot = await db.bale.create({ data: { businessId: shop.id, quantity: 1, investment: 15000, name: "Lote" } });
  await db.baleItem.create({ data: { productId: item.id, baleId: lot.id, position: 0 } });
  await db.sale.create({ data: { businessId: shop.id, productId: item.id, amountCents: 32000, soldAt: new Date(dec.start) } });
  await db.$executeRaw`INSERT INTO BaleMovement (id,productId,amountCents,createdAt) VALUES (${crypto.randomUUID()},${item.id},12000,'2026-12-01 07:00:00')`;
  await db.baleMovement.create({ data: { id: crypto.randomUUID(), productId: item.id, amountCents: -2000, createdAt: new Date(dec.end - 1) } });
  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({ gross: 17000, receipts: 12000, refunds: 2000, net: 10000, due: 20000, reimbursed: 2000 });
});

it("separa los saldos de apartados vigentes sin atribuirlos a meses previos", async () => {
  const shop = await business();
  const item = await product(shop.id);
  await db.reservation.create({ data: { productId: item.id, holder: "Prueba", paidCents: 10000, version: "1" } });
  await db.reservationEntry.create({ data: { productId: item.id, id: crypto.randomUUID(), action: "open", amountCents: 10000, createdAt: new Date(jan.start) } });
  expect(await monthlyReport(db, shop.id, jan)).toMatchObject({ sales: 0, due: 0, receipts: 10000, heldDue: 25000 });
  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({ heldDue: 0, receipts: 0 });
  expect((await monthlyReport(db, (await business()).id, jan)).heldDue).toBe(0);
});

it("separa las ventas del mes por medio declarado sin contarlo como cobro", async () => {
  const shop = await business();
  const sold = new Date(dec.start + 1000);
  const methods = ["Efectivo", "Efectivo", "Transferencia", null, "Transferencia"] as const;
  for (const [index, method] of methods.entries()) {
    const item = await product(shop.id);
    // La última venta cae en noviembre: no entra en diciembre.
    await db.sale.create({ data: { productId: item.id, businessId: shop.id, method, amountCents: 10000 + index, soldAt: index === 4 ? new Date(dec.start - 1) : sold } });
  }
  const report = await monthlyReport(db, shop.id, dec);
  expect(report).toMatchObject({ quantity: 4, sales: 40006, net: 0, receipts: 0 });
  expect(report.byMethod).toEqual({
    cash: { quantity: 2, sales: 20001 },
    transfer: { quantity: 1, sales: 10002 },
    unrecorded: { quantity: 1, sales: 10003 },
  });
});

it("excluye de la ganancia las ventas con costo pendiente y las informa aparte", async () => {
  const shop = await business();
  const known = await product(shop.id);
  const pending = await db.product.update({ where: { id: (await product(shop.id)).id }, data: { costCents: 0, costPending: true } });
  const inDec = new Date(dec.start + 1000);
  await db.sale.create({ data: { productId: known.id, businessId: shop.id, amountCents: 30000, soldAt: inDec } });
  await db.sale.create({ data: { productId: pending.id, businessId: shop.id, amountCents: 20000, soldAt: inDec } });
  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({
    quantity: 2, sales: 50000, costs: 15000, gross: 15000, pendingCost: { quantity: 1, sales: 20000 },
  });
  // Al completar el costo, la ganancia del mes deja de estar incompleta.
  await db.product.update({ where: { id: pending.id }, data: { costCents: 8000, costPending: false } });
  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({ costs: 23000, gross: 27000, pendingCost: { quantity: 0, sales: 0 } });
});

it("calcula el día en Hermosillo", () => {
  // 06:59 UTC del 2 de diciembre todavía es 1 de diciembre en Hermosillo (UTC−7).
  const late = todayRange(new Date("2026-12-02T06:59:00Z"));
  expect(new Date(late.start).toISOString()).toBe("2026-12-01T07:00:00.000Z");
  expect(new Date(late.end).toISOString()).toBe("2026-12-02T07:00:00.000Z");
  expect(late.label).toBe("martes, 1 de diciembre");
  expect(todayRange(new Date("2026-12-02T07:00:00Z")).start).toBe(late.end);
});

it("suma las ventas de hoy, excluye otros días y negocios, y separa las ventas sin costo", async () => {
  const shop = await business(), other = await business();
  const range = todayRange(new Date("2026-12-10T18:00:00Z"));
  const sell = async (businessId: string, soldAt: number, amountCents: number, pending = false) => {
    const item = await product(businessId);
    if (pending) await db.product.update({ where: { id: item.id }, data: { costCents: 0, costPending: true } });
    await db.sale.create({ data: { businessId, productId: item.id, amountCents, soldAt: new Date(soldAt) } });
  };
  await sell(shop.id, range.start, 30000);
  await sell(shop.id, range.end - 1, 20000, true);
  await sell(shop.id, range.start - 1, 99999);
  await sell(shop.id, range.end, 88888);
  await sell(other.id, range.start + 1000, 77777);
  // Fecha guardada como texto UTC, como puede devolverla libSQL.
  const textItem = await product(shop.id);
  await db.$executeRaw`INSERT INTO Sale (id, businessId, productId, amountCents, soldAt) VALUES (${crypto.randomUUID()}, ${shop.id}, ${textItem.id}, 25000, '2026-12-10 12:00:00')`;
  expect(await todaySales(db, shop.id, range)).toEqual({
    count: 3, revenue: 75000, profit: 15000 + 10000, pendingCost: { count: 1, revenue: 20000 },
  });
  expect(await todaySales(db, (await business()).id, range)).toEqual({ count: 0, revenue: 0, profit: 0, pendingCost: { count: 0, revenue: 0 } });
});

it("conserva en diciembre la venta y el cobro de las 23:30 del 31 en Caborca", async () => {
  const shop = await business();
  const item = await product(shop.id);
  const soldAt = new Date("2027-01-01T06:30:00Z");
  await db.product.update({
    where: { id: item.id },
    data: { status: "SOLD", costCents: 20000 },
  });
  await db.sale.create({ data: {
    businessId: shop.id, productId: item.id, amountCents: 35000, soldAt,
    movements: { create: { id: crypto.randomUUID(), amountCents: 35000, createdAt: soldAt, method: "Efectivo" } },
  } });

  expect(await monthlyReport(db, shop.id, dec)).toMatchObject({ quantity: 1, sales: 35000, gross: 15000, net: 35000 });
  expect(await monthlyReport(db, shop.id, jan)).toMatchObject({ quantity: 0, sales: 0, gross: 0, net: 0 });
  expect(reportPeriod(undefined, soldAt).month).toBe(dec.month);
  const lastDay = todayRange(new Date("2026-12-31T12:00:00Z"));
  expect(await todaySales(db, shop.id, lastDay)).toMatchObject({ count: 1, revenue: 35000, profit: 15000 });
});
