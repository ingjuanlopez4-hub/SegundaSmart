import type { PrismaClient } from "@prisma/client";
import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { db } from "@/lib/db";

export const CATALOG_PAGE_SIZE = 24;
// Fallback expiry if an invalidation is ever missed (e.g. it failed after a
// committed sale). Normal updates invalidate the tag immediately.
const CATALOG_CACHE_SECONDS = 60;

// Only what a public visitor may see: never cost, suggested price or owner data.
export const publicProductSelect = {
  id: true,
  reference: true,
  name: true,
  category: true,
  condition: true,
  defects: true,
  description: true,
  photoPath: true,
  priceCents: true,
  status: true,
} as const;

export function catalogTag(slug: string) {
  return `catalog:${slug}`;
}

export async function getCatalogPage(client: PrismaClient, slug: string, requestedPage: number) {
  const business = await client.business.findUnique({ where: { slug }, select: { id: true, name: true, slug: true } });
  if (!business) return null;
  const where = { businessId: business.id, status: "AVAILABLE" as const };
  const total = await client.product.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const products =
    total === 0
      ? []
      : await client.product.findMany({
          where,
          select: publicProductSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * CATALOG_PAGE_SIZE,
          take: CATALOG_PAGE_SIZE,
        });
  return { business: { name: business.name, slug: business.slug }, products, page, totalPages, total };
}

// Results are plain JSON (no Dates), so they survive the cache round-trip.
// React's cache() dedupes the metadata and page calls within one request, so a
// cold cache costs one database round instead of two.
export const getCachedCatalogPage = cache((slug: string, page: number) =>
  unstable_cache(() => getCatalogPage(db, slug, page), ["catalog-page", slug, String(page)], {
    tags: [catalogTag(slug)],
    revalidate: CATALOG_CACHE_SECONDS,
  })(),
);

/** Call after a committed write that changes which pieces are public. */
export function invalidateCatalog(slug: string) {
  try {
    revalidateTag(catalogTag(slug));
  } catch (error) {
    // The write already succeeded; failing the request would invite a retry.
    console.error("No se pudo invalidar el catálogo", error);
  }
}

export function catalogHref(slug: string, page: number) {
  return page > 1 ? `/catalogo/${slug}?pagina=${page}` : `/catalogo/${slug}`;
}
