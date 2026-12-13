import type { PrismaClient } from "@prisma/client";

export const publicFields = { id:true, name:true, reference:true, photoPath:true, priceCents:true, category:true, condition:true, defects:true, description:true, status:true } as const;

export function getPublicProduct(client: PrismaClient, businessSlug: string, productId: string) {
  return client.product.findFirst({
    select: publicFields,
    where: { id: productId, business: { slug: businessSlug }, status: "AVAILABLE", reservation: null },
  });
}
