import { Prisma, type PrismaClient } from "@prisma/client";
import { dayMs } from "./inventory-filters";
import { getProductIdFromPublicUrl, normalizeProductReference } from "./product-reference";

// SQLite guarda milisegundos con Prisma y también admite fechas de texto en Turso.
const timestamp = Prisma.sql`CASE WHEN typeof(p.createdAt) = 'text'
  THEN CAST(ROUND((julianday(p.createdAt) - 2440587.5) * 86400000) AS INTEGER)
  ELSE p.createdAt END`;

export function agedInventory(
  db: PrismaClient,
  input: { businessId: string; businessSlug: string; query: string; pendingCost?: boolean },
  days: number,
  now: number,
) {
  const { query, businessSlug, businessId } = input;
  const id = getProductIdFromPublicUrl(query, businessSlug);
  const search = !query ? Prisma.empty : id ? Prisma.sql`AND p.id = ${id}`
    : Prisma.sql`AND (p.name LIKE ${"%" + query + "%"} OR p.reference LIKE ${"%" + normalizeProductReference(query) + "%"})`;
  const source = Prisma.sql`FROM Product p WHERE p.businessId = ${businessId}
    ${input.pendingCost ? Prisma.sql`AND p.costPending = 1` : Prisma.empty}
    AND p.status = 'AVAILABLE' AND NOT EXISTS (SELECT 1 FROM Reservation r WHERE r.productId = p.id)
    AND ${timestamp} <= ${now - days * dayMs} ${search}`;
  return {
    async count() {
      const [row] = await db.$queryRaw<{ total: bigint }[]>`SELECT COUNT(*) AS total ${source}`;
      return Number(row.total);
    },
    async ids(limit: number, offset: number) {
      const rows = await db.$queryRaw<{ id: string }[]>`SELECT p.id ${source}
        ORDER BY ${timestamp} ASC, p.id ASC LIMIT ${limit} OFFSET ${offset}`;
      return rows.map(row => row.id);
    },
  };
}
