import { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(() => {
    throw new Error("cache down");
  }),
  unstable_cache: (fn: () => unknown) => fn,
}));

import { CATALOG_PAGE_SIZE, catalogHref, getCatalogPage, invalidateCatalog } from "./public-catalog";
import { getPublicProduct } from "./public-products";
import { getSaleOptions, SALE_OPTIONS_LIMIT } from "./sale-history";

const prisma = new PrismaClient();
let businessId: string;

function piece(i: number, overrides: Record<string, unknown> = {}) {
  return {
    businessId,
    reference: `PZ-${String(i).padStart(6, "0")}`,
    name: `Pieza ${i}`,
    category: "Hogar",
    condition: "Buen estado",
    description: "Pieza de prueba del catálogo",
    photoPath: "/p.jpg",
    costCents: 1234,
    priceCents: 5000,
    createdAt: new Date(Date.UTC(2026, 0, 1) + i * 60_000),
    ...overrides,
  };
}

beforeEach(async () => {
  await prisma.sale.deleteMany();
  await prisma.product.deleteMany();
  await prisma.session.deleteMany();
  await prisma.businessOwnership.deleteMany();
  await prisma.user.deleteMany();
  await prisma.business.deleteMany();
  businessId = (await prisma.business.create({ data: { name: "Tienda", slug: "tienda-catalogo" } })).id;
});
afterAll(() => prisma.$disconnect());

describe("catálogo público paginado", () => {
  it("pagina las piezas disponibles, más recientes primero, sin vendidas", async () => {
    await prisma.product.createMany({ data: Array.from({ length: CATALOG_PAGE_SIZE + 5 }, (_, i) => piece(i)) });
    await prisma.product.create({ data: piece(999, { status: "SOLD" }) });
    const first = await getCatalogPage(prisma, "tienda-catalogo", 1);
    expect(first).toMatchObject({ page: 1, totalPages: 2, total: CATALOG_PAGE_SIZE + 5 });
    expect(first!.products).toHaveLength(CATALOG_PAGE_SIZE);
    expect(first!.products[0].name).toBe(`Pieza ${CATALOG_PAGE_SIZE + 4}`);
    const second = await getCatalogPage(prisma, "tienda-catalogo", 2);
    expect(second!.products.map((p) => p.name)).toEqual(["Pieza 4", "Pieza 3", "Pieza 2", "Pieza 1", "Pieza 0"]);
    expect([...first!.products, ...second!.products].some((p) => p.name === "Pieza 999")).toBe(false);
  });

  it("ajusta páginas fuera de rango y devuelve null para un negocio inexistente", async () => {
    await prisma.product.create({ data: piece(1) });
    expect((await getCatalogPage(prisma, "tienda-catalogo", 50))!.page).toBe(1);
    expect((await getCatalogPage(prisma, "tienda-catalogo", 0))!.page).toBe(1);
    expect(await getCatalogPage(prisma, "no-existe", 1)).toBeNull();
  });

  it("no expone costo, precio sugerido ni datos del negocio, tampoco en la ficha", async () => {
    const created = await prisma.product.create({ data: piece(1, { suggestedCents: 4000 }) });
    const [product] = (await getCatalogPage(prisma, "tienda-catalogo", 1))!.products;
    const detail = await getPublicProduct(prisma, "tienda-catalogo", created.id);
    for (const value of [product, detail]) {
      expect(value).not.toHaveProperty("costCents");
      expect(value).not.toHaveProperty("suggestedCents");
      expect(value).not.toHaveProperty("businessId");
      expect(Object.values(value!).some((v: unknown) => v instanceof Date)).toBe(false);
    }
  });

  it("un fallo al invalidar no se propaga; los enlaces omiten la página 1", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(() => invalidateCatalog("tienda")).not.toThrow();
    } finally {
      log.mockRestore();
    }
    expect(catalogHref("tienda", 1)).toBe("/catalogo/tienda");
    expect(catalogHref("tienda", 3)).toBe("/catalogo/tienda?pagina=3");
  });
});

describe("opciones del formulario de venta", () => {
  const available = () => ({ businessId, status: "AVAILABLE" as const });

  it("limita la lista a las más recientes e indica que hay más", async () => {
    await prisma.product.createMany({ data: Array.from({ length: SALE_OPTIONS_LIMIT + 3 }, (_, i) => piece(i)) });
    const { products, truncated } = await getSaleOptions(prisma, available());
    expect(products).toHaveLength(SALE_OPTIONS_LIMIT);
    expect(truncated).toBe(true);
    expect(products[0].name).toBe(`Pieza ${SALE_OPTIONS_LIMIT + 2}`);
  });

  it("incluye la pieza del enlace aunque sea antigua, pero no una vendida o ajena", async () => {
    await prisma.product.createMany({ data: Array.from({ length: SALE_OPTIONS_LIMIT + 3 }, (_, i) => piece(i)) });
    const oldest = await prisma.product.findFirstOrThrow({ where: { name: "Pieza 0" } });
    const withOld = await getSaleOptions(prisma, available(), oldest.id);
    expect(withOld.products[0].id).toBe(oldest.id);
    expect(withOld.products).toHaveLength(SALE_OPTIONS_LIMIT + 1);
    const sold = await prisma.product.create({ data: piece(5000, { status: "SOLD" }) });
    expect((await getSaleOptions(prisma, available(), sold.id)).products.some((p) => p.id === sold.id)).toBe(false);
  });

  it("sin exceso de piezas no marca la lista como recortada", async () => {
    await prisma.product.createMany({ data: [piece(1), piece(2)] });
    expect(await getSaleOptions(prisma, available())).toMatchObject({
      truncated: false,
      products: [{ name: "Pieza 2" }, { name: "Pieza 1" }],
    });
  });
});
