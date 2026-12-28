// Sin dependencias de servidor: la demo aplica las mismas reglas en el navegador.

export type Deal = {
  id: string; reference: string; name: string; sold: number; price: number; cost: number | null;
  opportunityId: string | null;
  /** Última respuesta aceptada por el canal dentro de la ventana previa a la venta. */
  assistedAt: number | null;
  refunded: number;
};

export const defaultAttributionDays = 7;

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
