import { Prisma, type PrismaClient } from "@prisma/client";

export const reportZone = "America/Mexico_City";
export const firstMonth = "2020-01";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: reportZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", hourCycle: "h23",
});

function parts(date: Date) {
  return Object.fromEntries(calendar.formatToParts(date).map(part => [part.type, part.value]));
}

// La hora de Ciudad de México cambió con el horario de verano en años anteriores.
function midnight(utc: number) {
  const local = parts(new Date(utc));
  const represented = Date.UTC(+local.year, +local.month - 1, +local.day, +local.hour);
  return utc + (utc - represented);
}

export function reportPeriod(value?: string | string[], today = new Date()) {
  const local = parts(today);
  const current = local.year + "-" + local.month;
  const month = typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    && value >= firstMonth && value <= current ? value : current;
  const [year, number] = month.split("-").map(Number);
  const shift = (n: number) => Date.UTC(year, number - 1 + n, 1);
  const key = (n: number) => new Date(shift(n)).toISOString().slice(0, 7);
  return {
    month, current, start: midnight(shift(0)), end: midnight(shift(1)),
    previous: month > firstMonth ? key(-1) : null,
    next: month < current ? key(1) : null,
    title: new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", month: "long", year: "numeric" }).format(shift(0)),
  };
}

// SQLite y libSQL pueden devolver fechas en milisegundos o como texto UTC.
function timestamp(field: Prisma.Sql) {
  return Prisma.sql`CASE WHEN typeof(${field}) = 'text'
    THEN CAST(ROUND((julianday(${field}) - 2440587.5) * 86400000) AS INTEGER)
    ELSE ${field} END`;
}

export async function monthlyReport(db: PrismaClient, businessId: string, period: ReturnType<typeof reportPeriod>) {
  const { start, end } = period;
  // Se agregan los movimientos por pieza antes de unir ventas, para no multiplicar su importe.
  const [row] = await db.$queryRaw<Array<Record<string, bigint>>>`
    WITH events AS (
      SELECT e.productId AS pid, e.amountCents AS amount, ${timestamp(Prisma.sql`e.createdAt`)} AS stamp, 'hold' AS source
      FROM ReservationEntry e JOIN Product p ON p.id = e.productId WHERE p.businessId = ${businessId}
      UNION ALL
      SELECT m.productId, m.amountCents, ${timestamp(Prisma.sql`m.createdAt`)}, 'bale'
      FROM BaleMovement m JOIN Product p ON p.id = m.productId
      JOIN BaleItem i ON i.productId = p.id JOIN Bale b ON b.id = i.baleId
      WHERE p.businessId = ${businessId} AND b.businessId = ${businessId}
      UNION ALL
      SELECT s.productId, m.amountCents, ${timestamp(Prisma.sql`m.createdAt`)}, 'direct'
      FROM SaleMovement m JOIN Sale s ON m.saleId = s.id JOIN Product p ON s.productId = p.id
      WHERE p.businessId = ${businessId} AND s.businessId = ${businessId}
    ), cash AS (
      SELECT pid, SUM(amount) AS paid,
        SUM(CASE WHEN source != 'hold' AND amount < 0 THEN -amount ELSE 0 END) AS returned,
        SUM(CASE WHEN stamp >= ${start} AND amount > 0 THEN amount ELSE 0 END) AS receipts,
        SUM(CASE WHEN stamp >= ${start} AND amount < 0 THEN -amount ELSE 0 END) AS refunds,
        SUM(CASE WHEN stamp >= ${start} AND source = 'hold' AND amount > 0 THEN amount ELSE 0 END) AS deposits,
        SUM(CASE WHEN stamp >= ${start} AND source = 'hold' AND amount < 0 THEN -amount ELSE 0 END) AS cancelled
      FROM events WHERE stamp < ${end} GROUP BY pid
    ), deals AS (
      SELECT s.amountCents AS price, p.costCents AS cost, p.costPending AS pending, s.method AS method, ${timestamp(Prisma.sql`s.soldAt`)} AS sold,
        s.amountCents - COALESCE(c.paid,0) AS difference, COALESCE(c.returned,0) AS refunded
      FROM Sale s JOIN Product p ON s.productId = p.id LEFT JOIN cash c ON c.pid = p.id
      WHERE s.businessId = ${businessId} AND p.businessId = ${businessId}
    )
    SELECT
      COUNT(CASE WHEN sold >= ${start} THEN 1 END) AS quantity,
      COALESCE(SUM(CASE WHEN sold >= ${start} THEN price END),0) AS sales,
      COALESCE(SUM(CASE WHEN sold >= ${start} AND NOT pending THEN cost END),0) AS costs,
      COUNT(CASE WHEN sold >= ${start} AND pending THEN 1 END) AS pendingQuantity,
      COALESCE(SUM(CASE WHEN sold >= ${start} AND pending THEN price END),0) AS pendingSales,
      COUNT(CASE WHEN sold >= ${start} AND method = 'Efectivo' THEN 1 END) AS cashQuantity,
      COALESCE(SUM(CASE WHEN sold >= ${start} AND method = 'Efectivo' THEN price END),0) AS cashSales,
      COUNT(CASE WHEN sold >= ${start} AND method = 'Transferencia' THEN 1 END) AS transferQuantity,
      COALESCE(SUM(CASE WHEN sold >= ${start} AND method = 'Transferencia' THEN price END),0) AS transferSales,
      COALESCE(SUM(MAX(0,difference - refunded)),0) AS due,
      COALESCE(SUM(MIN(difference,refunded)),0) AS reimbursed,
      COALESCE((SELECT SUM(receipts) FROM cash),0) AS receipts,
      COALESCE((SELECT SUM(refunds) FROM cash),0) AS refunds,
      COALESCE((SELECT SUM(deposits) FROM cash),0) AS deposits,
      COALESCE((SELECT SUM(cancelled) FROM cash),0) AS cancelled,
      COALESCE((SELECT SUM(p.priceCents - r.paidCents) FROM Reservation r
        JOIN Product p ON p.id = r.productId
        WHERE p.businessId = ${businessId} AND p.status = 'AVAILABLE' AND ${period.month} = ${period.current}),0) AS heldDue
    FROM deals WHERE sold < ${end}
  `;
  const sales = Number(row.sales), costs = Number(row.costs);
  const pendingCost = { quantity: Number(row.pendingQuantity), sales: Number(row.pendingSales) };
  const receipts = Number(row.receipts), refunds = Number(row.refunds);
  return {
    // La ganancia bruta solo usa ventas con costo conocido; las demás se informan aparte.
    quantity: Number(row.quantity), sales, costs, gross: sales - pendingCost.sales - costs, pendingCost,
    receipts, refunds, net: receipts - refunds, deposits: Number(row.deposits),
    heldDue: Number(row.heldDue), cancelled: Number(row.cancelled), due: Number(row.due), reimbursed: Number(row.reimbursed),
    // Medio declarado al vender; no equivale a dinero recibido.
    byMethod: {
      cash: { quantity: Number(row.cashQuantity), sales: Number(row.cashSales) },
      transfer: { quantity: Number(row.transferQuantity), sales: Number(row.transferSales) },
      unrecorded: {
        quantity: Number(row.quantity) - Number(row.cashQuantity) - Number(row.transferQuantity),
        sales: sales - Number(row.cashSales) - Number(row.transferSales),
      },
    },
  };
}

/** Día actual en Ciudad de México, como rango UTC [start, end). */
export function todayRange(now = new Date()) {
  const local = parts(now);
  const day = Date.UTC(+local.year, +local.month - 1, +local.day);
  return {
    start: midnight(day), end: midnight(day + 86_400_000),
    label: new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(day),
  };
}

/** Ventas confirmadas hoy (fecha del servidor). Sin costo conocido no suman ganancia. */
export async function todaySales(db: PrismaClient, businessId: string, range: ReturnType<typeof todayRange>) {
  const sold = timestamp(Prisma.sql`s.soldAt`);
  const [row] = await db.$queryRaw<Array<Record<string, bigint>>>`
    SELECT
      COUNT(*) AS count,
      COALESCE(SUM(s.amountCents), 0) AS revenue,
      COALESCE(SUM(CASE WHEN p.costPending THEN 0 ELSE s.amountCents - p.costCents END), 0) AS profit,
      COUNT(CASE WHEN p.costPending THEN 1 END) AS pendingCount,
      COALESCE(SUM(CASE WHEN p.costPending THEN s.amountCents ELSE 0 END), 0) AS pendingRevenue
    FROM Sale s JOIN Product p ON p.id = s.productId
    WHERE s.businessId = ${businessId} AND p.businessId = ${businessId}
      AND ${sold} >= ${range.start} AND ${sold} < ${range.end}
  `;
  return {
    count: Number(row.count), revenue: Number(row.revenue), profit: Number(row.profit),
    pendingCost: { count: Number(row.pendingCount), revenue: Number(row.pendingRevenue) },
  };
}
