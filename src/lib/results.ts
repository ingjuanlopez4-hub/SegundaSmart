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
  /** Última respuesta aceptada por el canal dentro de la ventana previa a la venta. */
  assistedAt: number | null;
  refunded: number;
};

export const defaultAttributionDays = 7;

export async function getDeals(businessId: string, range: { start: number; end: number }, days = defaultAttributionDays): Promise<Deal[]> {
  const sold = timestamp(Prisma.sql`s.soldAt`), sent = timestamp(Prisma.sql`m.sentAt`);
  const rows = await db.$queryRaw<(Pick<Deal, "id" | "reference" | "name" | "opportunityId"> &
    Record<"price" | "sold" | "refunded", bigint> & Record<"cost" | "assistedAt", bigint | null>)[]>`
    SELECT s.id, p.reference, p.name, ${sold} AS sold, s.amountCents AS price,
      CASE WHEN p.costPending THEN NULL ELSE p.costCents END AS cost, o.id AS opportunityId,
      (SELECT MAX(${sent}) FROM Intervention i JOIN Message m ON m.id=i.messageId AND m.businessId=i.businessId
        LEFT JOIN DeliveryStatus d ON d.channelId=m.channelId AND d.externalId=m.externalId
        WHERE i.businessId=s.businessId AND i.opportunityId=o.id AND m.status='aceptado' AND COALESCE(d.status, '') <> 'fallido'
          AND ${sent} <= ${sold} AND ${sent} >= ${sold} - ${days * 86400000}) AS assistedAt,
      -(SELECT COALESCE(SUM(amountCents), 0) FROM SaleMovement WHERE saleId=s.id AND amountCents < 0)
      -(SELECT COALESCE(SUM(amountCents), 0) FROM BaleMovement WHERE productId=s.productId AND amountCents < 0) AS refunded
    FROM Sale s JOIN Product p ON p.id=s.productId AND p.businessId=s.businessId
    LEFT JOIN Opportunity o ON o.saleId=s.id AND o.businessId=s.businessId AND o.productId=s.productId
    WHERE s.businessId=${businessId} AND ${sold} >= ${range.start} AND ${sold} < ${range.end}
    ORDER BY sold DESC, s.id`;
  const optional = (value: bigint | null) => value === null ? null : Number(value);
  return rows.map(r => ({ ...r, sold: Number(r.sold), price: Number(r.price), refunded: Number(r.refunded),
    cost: optional(r.cost), assistedAt: optional(r.assistedAt) }));
}

/** Una venta con reembolso no se presenta como lograda con ayuda del servicio. */
export const isAssisted = (deal: Deal) => deal.assistedAt !== null && deal.refunded === 0;

export function summarize(deals: Deal[]) {
  let total = 0, linked = 0, gross = 0, pending = 0, refunded = 0;
  const assisted = { count: 0, total: 0, margin: 0, pending: 0 };
  for (const deal of deals) {
    total += deal.price;
    refunded += deal.refunded;
    if (deal.opportunityId) linked += deal.price;
    if (deal.cost === null) pending++;
    else gross += deal.price - deal.cost;
    if (!isAssisted(deal)) continue;
    assisted.count++;
    assisted.total += deal.price;
    if (deal.cost === null) assisted.pending++;
    else assisted.margin += deal.price - deal.cost;
  }
  return { total, linked, gross, pending, refunded, assisted };
}

type Assumptions = { serviceCents: number | null; extraCents: number | null; baselineMarginCents: number | null } | null;
/**
 * Retorno de un mes completo frente al margen de referencia del propietario.
 * Devuelve el motivo cuando falta un dato: no se completa con supuestos.
 */
export function monthlyReturn(period: string, totals: Pick<ReturnType<typeof summarize>, "gross" | "pending" | "refunded">, profile: Assumptions) {
  if (period !== "Mes anterior") return { reason: "Elige «Mes anterior». El retorno se compara con un mes completo." };
  if (!profile || profile.serviceCents === null || profile.baselineMarginCents === null)
    return { reason: "Faltan el costo mensual del servicio y tu margen de referencia en Ajustes de la tienda." };
  if (totals.pending) return { reason: `Falta el costo de ${totals.pending} pieza(s) vendidas en el mes.` };
  const incrementalMargin = totals.gross - totals.refunded - profile.baselineMarginCents;
  const estimate = estimateReturn({ monthly: profile.serviceCents, ai: profile.extraCents ?? 0, messaging: 0, infrastructure: 0, incrementalMargin });
  if (estimate.roi === null || estimate.net === null) return { reason: "El costo del periodo es cero. No hay retorno que calcular." };
  return { incrementalMargin, cost: estimate.cost, net: estimate.net, roi: estimate.roi };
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
