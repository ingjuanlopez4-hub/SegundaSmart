import type { PrismaClient } from "@prisma/client";
import { publicProductSelect } from "./public-catalog";

export function getPublicProduct(client: PrismaClient, businessSlug: string, productId: string) {
  return client.product.findFirst({
    where: { id: productId, business: { slug: businessSlug }, status: "AVAILABLE" },
    select: publicProductSelect,
  });
}
