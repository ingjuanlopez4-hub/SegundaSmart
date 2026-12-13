import type { PrismaClient } from "@prisma/client";
import type { InventoryStatus } from "./inventory-filters";
import { productSearchWhere } from "./product-search";

export const INVENTORY_PAGE_SIZE = 24;

export function parseInventoryPage(
  value: string | string[] | undefined,
): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number(raw);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export async function getInventoryPage(
  prisma: PrismaClient,
  input: {
    businessId: string;
    businessSlug: string;
    query: string;
    status: InventoryStatus;
    page: number;
  },
) {
  const where = productSearchWhere({
    businessId: input.businessId,
    businessSlug: input.businessSlug,
    query: input.query,
  });
  const [groups, reserved, registered] = await Promise.all([
    prisma.product.groupBy({ by: ["status"], where, _count: { _all: true } }),
    prisma.product.count({ where: { ...where, reservation: { isNot: null } } }),
    input.query
      ? prisma.product.count({ where: { businessId: input.businessId } })
      : Promise.resolve(null),
  ]);
  const available =
    (groups.find((group) => group.status === "AVAILABLE")?._count._all ?? 0) -
    reserved;
  const sold =
    groups.find((group) => group.status === "SOLD")?._count._all ?? 0;
  const total = available + sold + reserved;
  const matching =
    input.status === "apartadas"
      ? reserved
      : input.status === "disponibles"
        ? available
        : input.status === "vendidas"
          ? sold
          : total;
  const totalPages = Math.max(1, Math.ceil(matching / INVENTORY_PAGE_SIZE));
  const page = Math.min(parseInventoryPage(String(input.page)), totalPages);
  const products =
    matching === 0
      ? []
      : await prisma.product.findMany({
          where: {
            ...where,
            ...(
              {
                todas: {},
                disponibles: { status: "AVAILABLE", reservation: null },
                vendidas: { status: "SOLD" },
                apartadas: { reservation: { isNot: null } },
              } as const
            )[input.status],
          },
          include: {
            reservation: true,
            entries: { orderBy: { createdAt: "desc" }, take: 20 },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: INVENTORY_PAGE_SIZE,
          skip: (page - 1) * INVENTORY_PAGE_SIZE,
        });
  return {
    products,
    available,
    reserved,
    sold,
    total,
    matching,
    totalProducts: registered ?? total,
    page,
    totalPages,
  };
}
