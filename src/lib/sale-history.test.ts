import { monthlyReport, reportPeriod } from "./monthly-report";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  getSalesMetrics,
  getPendingSalesPage, historyHref,
  getSalesPage,
  parseSalesPage,
  SALES_PAGE_SIZE,
} from "./sale-history";

const prisma = new PrismaClient();

beforeEach(async () => {
  await prisma.sale.deleteMany();
  await prisma.product.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
  await prisma.business.deleteMany();
});
afterAll(() => prisma.$disconnect());

async function createSales(businessId: string, count: number) {
  const products = Array.from({ length: count }, (_, index) => ({
    id: `${businessId}-product-${index}`,
    businessId,
    reference: `PZ-${String(index).padStart(10, "0")}`,
    name: `Producto ${index}`,
    category: "Hogar",
    condition: "Buen estado",
    description: "Artículo usado",
    photoPath: "/test.jpg",
    costCents: 1_000 + index,
    priceCents: 2_000 + index,
    status: "SOLD" as const,
  }));
  await prisma.product.createMany({ data: products });
  await prisma.sale.createMany({
    data: products.map((product, index) => ({
      id: `${businessId}-sale-${String(index).padStart(3, "0")}`,
      businessId,
      productId: product.id,
      amountCents: 2_000 + index,
      soldAt: new Date("2026-07-29T12:00:00.000Z"),
    })),
  });
}

describe("historial y métricas de ventas", () => {
  it("valida el número de página", () => {
    expect(parseSalesPage("2")).toBe(2);
    expect(parseSalesPage(["3", "4"])).toBe(3);
    expect(parseSalesPage("0")).toBe(1);
    expect(parseSalesPage("1.5")).toBe(1);
    expect(parseSalesPage("texto")).toBe(1);
  });

  it("incluye las 51 ventas en los totales y pagina sin omisiones", async () => {
    const business = await prisma.business.create({
      data: { name: "Tienda", slug: `tienda-${crypto.randomUUID()}` },
    });
    await createSales(business.id, 51);

    const metrics = await getSalesMetrics(prisma, business.id);
    expect(metrics).toEqual({ count: 51, revenue: 103_275, profit: 51_000, pendingCost: { count: 0, revenue: 0 } });

    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        getSalesPage(prisma, business.id, page, metrics.count),
      ),
    );
    const ids = pages.flatMap((result) => result.sales.map((sale) => sale.id));
    expect(pages.map((result) => result.sales.length)).toEqual([
      SALES_PAGE_SIZE,
      SALES_PAGE_SIZE,
      11,
    ]);
    expect(pages[2]).toMatchObject({ page: 3, totalPages: 3 });
    expect(new Set(ids).size).toBe(51);
  });

  it("ajusta páginas fuera de rango y conserva el estado vacío", async () => {
    const business = await prisma.business.create({
      data: { name: "Vacía", slug: `vacia-${crypto.randomUUID()}` },
    });

    expect(await getSalesMetrics(prisma, business.id)).toEqual({
      count: 0,
      revenue: 0,
      profit: 0,
      pendingCost: { count: 0, revenue: 0 },
    });
    const page = await getSalesPage(prisma, business.id, 99, 0);
    expect(page).toMatchObject({ sales: [], page: 1, totalPages: 1 });
  });

  it("no cuenta como ganancia las ventas con costo pendiente y las informa aparte", async () => {
    const business = await prisma.business.create({ data: { name: "Tienda", slug: `pend-${crypto.randomUUID()}` } });
    await createSales(business.id, 3);
    await prisma.product.update({ where: { id: `${business.id}-product-1` }, data: { costCents: 0, costPending: true } });
    // Ventas 2000, 2001, 2002; costos 1000 y 1002 conocidos: ganancia 1000 + 1000.
    expect(await getSalesMetrics(prisma, business.id)).toEqual({ count: 3, revenue: 6_003, profit: 2_000, pendingCost: { count: 1, revenue: 2_001 } });
    const page = await getSalesPage(prisma, business.id, 1, 3);
    expect(page.sales.find(sale => sale.productId === `${business.id}-product-1`)?.product).toMatchObject({ costPending: true });
  });

  it("aísla métricas e historial entre negocios", async () => {
    const [first, second] = await Promise.all([
      prisma.business.create({
        data: { name: "Uno", slug: `uno-${crypto.randomUUID()}` },
      }),
      prisma.business.create({
        data: { name: "Dos", slug: `dos-${crypto.randomUUID()}` },
      }),
    ]);
    await createSales(first.id, 2);
    await createSales(second.id, 3);

    expect((await getSalesMetrics(prisma, first.id)).count).toBe(2);
    const page = await getSalesPage(prisma, first.id, 1, 2);
    expect(page.sales).toHaveLength(2);
    expect(page.sales.every((sale) => sale.businessId === first.id)).toBe(true);
  });
});

describe("cobros pendientes", () => {
  it("concilia pagos, apartados, cancelaciones y reembolsos con el reporte", async () => {
    const { id } = await prisma.business.create({ data: { name: "Uno", slug: "uno" } });
    await createSales(id, 4);
    const product = (i: number) => id + "-product-" + i;
    const sale = (i: number) => id + "-sale-00" + i;
    const createdAt = new Date("2026-07-30T12:00:00Z");
    await prisma.sale.update({ where: { id: sale(3) }, data: { method: "Efectivo" } });
    await prisma.saleMovement.createMany({ data: [
      { id: "a", saleId: sale(0), amountCents: 2000, createdAt },
      { id: "b", saleId: sale(0), amountCents: -400, createdAt },
      { id: "c", saleId: sale(1), amountCents: 1100, createdAt },
      { id: "d", saleId: sale(1), amountCents: -200, createdAt },
    ] });
    await prisma.reservationEntry.createMany({ data: [
      { id: "e", productId: product(1), action: "open", amountCents: 300, createdAt },
      { id: "f", productId: product(1), action: "cancel", amountCents: -300, createdAt },
      { id: "g", productId: product(2), action: "open", amountCents: 502, createdAt },
    ] });
    await prisma.bale.create({ data: { businessId: id, name: "Lote", quantity: 1, investment: 1002,
      items: { create: { productId: product(2), position: 0, movements: { create: { id: "h", amountCents: 500, createdAt } } } } } });
    const result = await getPendingSalesPage(prisma, id, 1);
    expect(result.count).toBe(3);
    expect(result.balances).toEqual(new Map([[sale(1), 901], [sale(2), 1000], [sale(3), 2003]]));
    expect(result.total).toBe(3904);
    const report = await monthlyReport(prisma, id, reportPeriod("2026-07", new Date("2026-08-10")));
    expect(result.total).toBe(report.due);
  });

  it("aísla el negocio, filtra antes de paginar y ajusta la página al liquidar", async () => {
    const { id } = await prisma.business.create({ data: { name: "Uno", slug: "uno" } });
    const other = await prisma.business.create({ data: { name: "Dos", slug: "dos" } });
    await createSales(other.id, 5);
    await createSales(id, 21);
    const last = await getPendingSalesPage(prisma, id, 2);
    expect(last).toMatchObject({ count: 21, page: 2, totalPages: 2 });
    expect(last.sales.map(s => s.businessId)).toEqual([id]);
    await prisma.saleMovement.create({ data: { id: "paid", saleId: last.sales[0].id, amountCents: last.sales[0].amountCents } });
    const first = await getPendingSalesPage(prisma, id, 2);
    expect(first).toMatchObject({ count: 20, page: 1, totalPages: 1 });
    expect(first.sales).toHaveLength(20);
    expect(first.balances.has(last.sales[0].id)).toBe(false);
    expect(historyHref("A & B", true, 2)).toBe("/app/ventas?q=A+%26+B&saldo=pendiente&pagina=2#historial");
  });
});
