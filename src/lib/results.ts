import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { paymentEvents, reportPeriod, timestamp } from "./monthly-report";
import { readFacts } from "./messaging/draft";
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
  id: string; productId: string; reference: string; name: string; sold: number; price: number; cost: number | null;
  opportunityId: string | null;
  /** Devoluciones registradas después de vender, hasta hoy. */
  refunded: number;
  /** Personas que preguntaron por la pieza mientras no se confirme al comprador. */
  interested: number;
  assist: Assist | null;
};
export type Assist = { conversationId: string; sentAt: Date };

/** Días previos a la venta en los que una respuesta sugerida cuenta como asistencia. */
export const assistDays = 7;

/**
 * Última respuesta sugerida sobre la misma pieza, enviada al mismo interesado que
 * compró. Todo se une por identificadores: no prueba que la respuesta causara la venta.
 */
async function findAssists(businessId: string, deals: { id: string; productId: string; opportunityId: string | null; sold: number }[]) {
  const linked = deals.filter(deal => deal.opportunityId);
  const found = new Map<string, Assist>();
  if (!linked.length) return found;
  const drafts = await db.replyDraft.findMany({
    where: { businessId, sent: { status: "aceptado", sentAt: {
      gte: new Date(Math.min(...linked.map(d => d.sold)) - assistDays * 86400000), lte: new Date(Math.max(...linked.map(d => d.sold))) } } },
    select: { facts: true, conversationId: true, sent: { select: { sentAt: true, channelId: true, externalId: true } },
      conversation: { select: { inquiries: { select: { opportunityId: true } } } } },
    orderBy: { sent: { sentAt: "desc" } },
  });
  const failed = new Set((await db.deliveryStatus.findMany({ where: { businessId, status: "fallido" }, select: { channelId: true, externalId: true } }))
    .map(d => d.channelId + " " + d.externalId));
  for (const { facts, conversationId, conversation, sent } of drafts) {
    if (!sent || failed.has(sent.channelId + " " + sent.externalId)) continue;
    const pieces = new Set(readFacts(facts).filter(fact => fact.chosen && fact.available).map(fact => fact.id));
    for (const deal of linked) {
      const before = deal.sold - sent.sentAt.getTime();
      if (!found.has(deal.id) && pieces.has(deal.productId) && before >= 0 && before <= assistDays * 86400000
        && conversation.inquiries.some(inquiry => inquiry.opportunityId === deal.opportunityId)) found.set(deal.id, { conversationId, sentAt: sent.sentAt });
    }
  }
  return found;
}

export async function getDeals(businessId: string, range: { start: number; end: number }): Promise<Deal[]> {
  const sold = timestamp(Prisma.sql`s.soldAt`);
  const rows = await db.$queryRaw<{ id: string; productId: string; reference: string; name: string; opportunityId: string | null;
    price: bigint; cost: bigint | null; sold: bigint; refunded: bigint; interested: bigint }[]>`
    WITH refunds AS (SELECT pid, SUM(-amount) AS amount FROM (${paymentEvents(businessId)}) WHERE source != 'hold' AND amount < 0 GROUP BY pid)
    SELECT s.id, p.id AS productId, p.reference, p.name, ${sold} AS sold, s.amountCents AS price, COALESCE(r.amount, 0) AS refunded,
      CASE WHEN p.costPending THEN NULL ELSE p.costCents END AS cost, o.id AS opportunityId,
      (SELECT COUNT(*) FROM Opportunity i WHERE o.id IS NULL AND i.businessId=s.businessId AND i.productId=s.productId
        AND i.status NOT IN ('Perdida', 'Cancelada')) AS interested
    FROM Sale s JOIN Product p ON p.id=s.productId AND p.businessId=s.businessId
    LEFT JOIN refunds r ON r.pid=p.id
    LEFT JOIN Opportunity o ON o.saleId=s.id AND o.businessId=s.businessId AND o.productId=s.productId
    WHERE s.businessId=${businessId} AND ${sold} >= ${range.start} AND ${sold} < ${range.end}
    ORDER BY sold DESC, s.id`;
  const deals = rows.map(row => ({ ...row, sold: Number(row.sold), price: Number(row.price), cost: row.cost === null ? null : Number(row.cost),
    refunded: Number(row.refunded), interested: Number(row.interested) }));
  const assists = await findAssists(businessId, deals);
  return deals.map(deal => ({ ...deal, assist: assists.get(deal.id) ?? null }));
}

export function summarize(deals: Deal[]) {
  let total = 0, linked = 0, gross = 0, pending = 0, unconfirmed = 0;
  const assisted = { count: 0, net: 0, margin: 0, pending: 0 };
  for (const deal of deals) {
    total += deal.price;
    if (deal.opportunityId) linked += deal.price;
    else if (deal.interested) unconfirmed++;
    if (deal.cost === null) pending++;
    else gross += deal.price - deal.cost;
    // Una venta devuelta por completo no es un resultado.
    const net = Math.max(0, deal.price - deal.refunded);
    if (!deal.assist || !net) continue;
    assisted.count++;
    assisted.net += net;
    if (deal.cost === null) assisted.pending++;
    else assisted.margin += net - deal.cost;
  }
  return { total, linked, gross, pending, unconfirmed, assisted };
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
