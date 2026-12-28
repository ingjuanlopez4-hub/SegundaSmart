import { categoryKey, matchingPieces } from "./interests";
import { db } from "./db";
import { dayMs } from "./inventory-filters";
import { getPendingSalesPage } from "./sale-history";

/** Días sin abonos a partir de los cuales un apartado se marca como atrasado. */
export const staleReservationDays = 7;

/** Saldos de apartados y ventas. Los apartados con más tiempo sin abonar van primero. */
export async function toCollect(businessId: string, take: number, now = Date.now()) {
  const [reservations, sales] = await Promise.all([
    db.reservation.findMany({ where: { product: { businessId } }, select: { holder: true, paidCents: true, product: { select: { name: true, reference: true, priceCents: true,
      entries: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } } } } }),
    getPendingSalesPage(db, businessId, 1),
  ]);
  const rows = reservations.map(({ holder, paidCents, product }) => ({ reference: product.reference, holder, name: product.name, due: product.priceCents - paidCents,
    days: product.entries[0] ? Math.max(0, Math.floor((now - product.entries[0].createdAt.getTime()) / dayMs)) : 0 }))
    .sort((a, b) => b.days - a.days || b.due - a.due);
  return { reservations: { count: rows.length, total: rows.reduce((sum, row) => sum + row.due, 0), rows: rows.slice(0, take) },
    sales: { count: sales.count, total: sales.total } };
}

/** Piezas disponibles que coinciden con lo que un cliente pidió y para las que aceptó avisos. */
export async function wanted(businessId: string, take: number) {
  const [interests, pieces] = await Promise.all([
    // Clientes solo muestra personas con alguna oportunidad: sin ella no hay ficha que abrir.
    db.customerInterest.findMany({ where: { businessId, customer: { opportunities: { some: {} } } }, select: { categoryKey: true, maxCents: true, customer: { select: { id: true, name: true, phone: true,
      consents: { where: { purpose: "Promociones" }, orderBy: { id: "desc" }, take: 1, select: { granted: true } }, opportunities: { select: { productId: true } } } } } }),
    db.product.findMany({ where: { businessId, status: "AVAILABLE", reservation: null }, orderBy: { createdAt: "desc" }, take: 500, select: { id: true, name: true, category: true, priceCents: true } }),
  ]);
  const byCategory = Map.groupBy(pieces, piece => categoryKey(piece.category));
  const rows = interests.filter(({ customer }) => customer.consents[0]?.granted).flatMap(({ customer, ...interest }) => {
    // Lo que ya le ofreciste o preguntó tiene su propio seguimiento.
    const known = new Set(customer.opportunities.map(o => o.productId));
    const matches = matchingPieces(interest, byCategory.get(interest.categoryKey) ?? []).filter(piece => !known.has(piece.id));
    return matches.length ? [{ customer: { id: customer.id, name: customer.name, phone: customer.phone }, piece: matches[0], more: matches.length - 1 }] : [];
  }).sort((a, b) => b.piece.priceCents - a.piece.priceCents);
  return { total: rows.length, rows: rows.slice(0, take) };
}
