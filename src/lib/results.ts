import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { reportPeriod, timestamp } from "./monthly-report";
import { midnight, parts, todayRange } from "./report-day";

export const periods = ["Hoy", "Esta semana", "Este mes", "Mes anterior", "Personalizado"] as const;
const custom = z.object({ desde: z.string().date(), hasta: z.string().date() });
type Params = Record<string, string | string[] | undefined>;

export function resultRange(params: Params, now = new Date()) {
  const period = z.enum(periods).catch("Este mes").parse(params.periodo);
  const { year, month, day } = parts(now);
  const today = Date.UTC(+year, +month - 1, +day);
  const current = reportPeriod(undefined, now);
  if (period === "Hoy") return { ...todayRange(now), period };
  if (period === "Esta semana") {
    const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * 86400000;
    return { start: midnight(monday), end: midnight(monday + 7 * 86400000), period };
  }
  if (period === "Personalizado") {
    const dates = custom.safeParse(params);
    if (!dates.success || dates.data.desde > dates.data.hasta || dates.data.desde < "2020-01-01" ||
        dates.data.hasta > [year,month,day].join("-")) return null;
    return { start: midnight(Date.parse(dates.data.desde)), end: midnight(Date.parse(dates.data.hasta) + 86400000), period };
  }
  return { ...(period === "Mes anterior" ? reportPeriod(current.previous ?? undefined, now) : current), period };
}

export type Deal = {
  id: string; reference: string; name: string; sold: number; price: number; cost: number | null;
  opportunityId: string | null;
};

export async function getDeals(businessId: string, range: { start: number; end: number }): Promise<Deal[]> {
  const sold = timestamp(Prisma.sql`s.soldAt`);
  const rows = await db.$queryRaw<(Omit<Deal, "price" | "cost" | "sold"> & { price: bigint; cost: bigint | null; sold: bigint })[]>`
    SELECT s.id, p.reference, p.name, ${sold} AS sold, s.amountCents AS price,
      CASE WHEN p.costPending THEN NULL ELSE p.costCents END AS cost, o.id AS opportunityId
    FROM Sale s JOIN Product p ON p.id=s.productId AND p.businessId=s.businessId
    LEFT JOIN Opportunity o ON o.saleId=s.id AND o.businessId=s.businessId AND o.productId=s.productId
    WHERE s.businessId=${businessId} AND ${sold} >= ${range.start} AND ${sold} < ${range.end}
    ORDER BY sold DESC, s.id`;
  return rows.map(r => ({ ...r, sold: Number(r.sold), price: Number(r.price), cost: r.cost === null ? null : Number(r.cost) }));
}

export function summarize(deals: Deal[]) {
  let total = 0, linked = 0, gross = 0, pending = 0;
  for (const deal of deals) {
    total += deal.price;
    if (deal.opportunityId) linked += deal.price;
    if (deal.cost === null) pending++;
    else gross += deal.price - deal.cost;
  }
  return { total, linked, gross, pending };
}

export function estimateReturn(input: {
  monthly: number; ai: number; messaging: number; infrastructure: number; incrementalMargin: number | null;
}) {
  const costs = [input.monthly, input.ai, input.messaging, input.infrastructure];
  const cost = costs.reduce((sum, value) => sum + value, 0);
  const margin = input.incrementalMargin;
  if (costs.some(c => !Number.isSafeInteger(c) || c < 0) || !Number.isSafeInteger(cost) ||
    (margin !== null && (!Number.isSafeInteger(margin) || !Number.isSafeInteger(margin - cost))))
    throw new RangeError("Importes inválidos en centavos");
  const net = margin === null ? null : margin - cost;
  return { cost, net, roi: net === null || cost === 0 ? null : 100 * (net / cost) };
}
