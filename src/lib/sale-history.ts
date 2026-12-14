import { paymentEvents } from "./monthly-report";
import { Prisma, type PrismaClient } from "@prisma/client";

export const SALES_PAGE_SIZE = 20;

export function parseSalesPage(value: string | string[] | undefined): number {
  const page = Array.isArray(value) ? value[0] : value;
  if (!page || !/^\d+$/.test(page)) return 1;

  const parsed = Number(page);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export async function getSalesMetrics(client: PrismaClient, businessId: string) {
  const [totals] = await client.$queryRaw<
    Array<{ count: bigint; revenue: bigint; profit: bigint; pendingCount: bigint; pendingRevenue: bigint }>
  >`
    SELECT
      COUNT(*) AS count,
      COALESCE(SUM(s.amountCents), 0) AS revenue,
      -- Una pieza sin costo conocido no aporta ganancia: se cuenta aparte.
      COALESCE(SUM(CASE WHEN p.costPending THEN 0 ELSE s.amountCents - p.costCents END), 0) AS profit,
      COUNT(CASE WHEN p.costPending THEN 1 END) AS pendingCount,
      COALESCE(SUM(CASE WHEN p.costPending THEN s.amountCents ELSE 0 END), 0) AS pendingRevenue
    FROM Sale AS s
    INNER JOIN Product AS p ON p.id = s.productId
    WHERE s.businessId = ${businessId}
  `;

  return {
    count: Number(totals.count),
    revenue: Number(totals.revenue),
    profit: Number(totals.profit),
    // Ventas con costo pendiente: la ganancia acumulada está incompleta.
    pendingCost: { count: Number(totals.pendingCount), revenue: Number(totals.pendingRevenue) },
  };
}

export function historyHref(query: string, pending: boolean, page = 1, product?: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (product) params.set("producto", product);
  if (pending) params.set("saldo", "pendiente");
  if (page > 1) params.set("pagina", String(page));
  return `/app/ventas${params.size ? "?" + params : ""}#historial`;
}

// Mismo criterio que el reporte mensual, con todos los movimientos registrados.
// Se resta el total recibido antes de reembolsos, salvo cancelaciones de apartado.
function outstandingSales(businessId: string) {
  return Prisma.sql`
    WITH events AS (${paymentEvents(businessId)}),
    paid AS (
      SELECT pid, SUM(amount) AS amount FROM events
      WHERE source = 'hold' OR amount > 0 GROUP BY pid
    ), pending AS (
      SELECT s.id, s.soldAt, s.amountCents - COALESCE(paid.amount, 0) AS due
      FROM Sale s JOIN Product p ON p.id = s.productId
      LEFT JOIN paid ON paid.pid = s.productId
      WHERE s.businessId = ${businessId} AND p.businessId = ${businessId}
        AND s.amountCents > COALESCE(paid.amount, 0)
    )`;
}

export async function getPendingSalesPage(client: PrismaClient, businessId: string, requestedPage: number) {
  const source = outstandingSales(businessId);
  return client.$transaction(async tx => {
    const [summary] = await tx.$queryRaw<{quantity: bigint; total: bigint}[]>`
      ${source} SELECT COUNT(*) AS quantity, COALESCE(SUM(due), 0) AS total FROM pending`;
    const count = Number(summary.quantity);
    const page = Math.min(requestedPage, Math.max(1, Math.ceil(count / SALES_PAGE_SIZE)));
    const rows = count ? await tx.$queryRaw<{id: string; due: bigint}[]>`
      ${source} SELECT id, due FROM pending ORDER BY soldAt DESC, id DESC
      LIMIT ${SALES_PAGE_SIZE} OFFSET ${(page - 1) * SALES_PAGE_SIZE}` : [];
    const result = await getSalesPage(tx, businessId, page, count, rows.map(row => row.id));
    return { ...result, count, total: Number(summary.total), balances: new Map(rows.map(row => [row.id, Number(row.due)])) };
  });
}

export async function getSalesPage(
  client: Prisma.TransactionClient,
  businessId: string,
  requestedPage: number,
  totalSales: number,
  ids?: string[],
) {
  const totalPages = Math.max(1, Math.ceil(totalSales / SALES_PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const sales = await client.sale.findMany({
    where: { businessId, product: { businessId }, ...(ids ? { id: { in: ids } } : {}) },
    include: {
      movements: { select: { amountCents: true, createdAt: true, method: true }, orderBy: { createdAt: "desc" } },
      product: { select: {
        name: true, reference: true, costCents: true, costPending: true,
        entries: { select: { amountCents: true, createdAt: true, method: true } },
        baleItem: { select: { baleId: true, movements: { select: { amountCents: true } } } },
      } },
    },
    orderBy: [{ soldAt: "desc" }, { id: "desc" }],
    skip: ids ? 0 : (page - 1) * SALES_PAGE_SIZE,
    take: SALES_PAGE_SIZE,
  });

  return { sales, page, totalPages };
}
