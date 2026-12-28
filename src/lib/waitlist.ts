import type { PrismaClient } from "@prisma/client";
import { matchingPieces } from "./interests";

const scanned = 500;

/**
 * Clientes que buscan algo ya disponible y todavía no tienen una consulta por esa
 * pieza. Aviso interno: no contacta a nadie ni supone permiso para hacerlo.
 */
export async function getWaitlist(client: PrismaClient, businessId: string) {
  const [interests, pieces] = await Promise.all([
    client.customerInterest.findMany({ where: { businessId }, orderBy: [{ createdAt: "asc" }, { customerId: "asc" }], take: scanned,
      select: { categoryKey: true, category: true, detail: true, maxCents: true, customerId: true,
        customer: { select: { name: true, phone: true, opportunities: { where: { businessId }, select: { productId: true } } } } } }),
    client.product.findMany({ where: { businessId, status: "AVAILABLE", reservation: null }, orderBy: { createdAt: "desc" }, take: scanned,
      select: { id: true, name: true, category: true, priceCents: true } }),
  ]);
  return interests.flatMap(({ customer, customerId, ...interest }) => {
    const known = new Set(customer.opportunities.map(o => o.productId));
    const matches = matchingPieces(interest, pieces).filter(piece => !known.has(piece.id));
    return matches.length ? [{ customerId, name: customer.name, phone: customer.phone, category: interest.category,
      detail: interest.detail, piece: matches[0].name, count: matches.length }] : [];
  });
}
