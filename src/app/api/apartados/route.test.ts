import { afterAll, beforeEach, it, expect, vi } from "vitest";
import { db } from "@/lib/db";
import { getInventoryPage } from "@/lib/inventory-page";
import { getPublicProduct } from "@/lib/public-products";
import { getSalesMetrics } from "@/lib/sale-history";
import { registerSale, ProductAlreadySoldError } from "@/lib/sales";
import { POST } from "./route";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ requireApiUser: auth }));
let businessId: string, productId: string, slug: string;
const id = () => crypto.randomUUID();
const open = (amount = "100") => ({
  action: "open",
  id: id(),
  holder: "Alias privado",
  amount,
  method: "Efectivo",
});
const pay = (version: string, amount: string) => ({
  action: "pay",
  id: id(),
  version,
  amount,
  method: "Transferencia",
});
const send = (operation: object) =>
  POST(
    new Request("http://localhost/api/apartados", {
      method: "POST",
      body: JSON.stringify({ productId, operation }),
    }),
  );
const sell = () =>
  registerSale(db, { businessId, productId, amountCents: 35000 });
const held = () => db.reservation.findUnique({ where: { productId } });
const inventory = (status: "apartadas" | "disponibles") =>
  getInventoryPage(db, {
    businessId,
    businessSlug: slug,
    query: "mezclilla",
    status,
    page: 1,
  });
beforeEach(async () => {
  slug = id();
  const business = await db.business.create({
    data: { name: "Ejemplo", slug },
  });
  businessId = business.id;
  productId = (
    await db.product.create({
      data: {
        businessId,
        name: "Chamarra de mezclilla",
        reference: "PZ-024",
        category: "Ropa",
        condition: "Buen estado",
        photoPath: "/demo/chamarra.webp",
        description: "Chamarra azul",
        priceCents: 35000,
        costCents: 15000,
      },
    })
  ).id;
  auth.mockResolvedValue({ businessId });
});
afterAll(() => db.$disconnect());

it("aparta por 100, bloquea venta directa y catálogo, liquida por 350 una sola vez", async () => {
  const first = open();
  expect((await send(first)).status).toBe(200);
  expect((await send(first)).status).toBe(409);
  expect(await getPublicProduct(db, slug, productId)).toBeNull();
  await expect(sell()).rejects.toBeInstanceOf(ProductAlreadySoldError);
  expect(await inventory("disponibles")).toMatchObject({
    available: 0,
    matching: 0,
    total: 1,
  });
  const result = await inventory("apartadas");
  expect(result.matching).toBe(1);
  expect(
    result.products[0].priceCents - result.products[0].reservation!.paidCents,
  ).toBe(25000);
  expect((await getSalesMetrics(db, businessId)).count).toBe(0);
  const second = pay(first.id, "50.25");
  expect((await send(second)).status).toBe(200);
  expect((await send(pay(first.id, "50.25"))).status).toBe(409);
  expect((await send(pay(second.id, "200"))).status).toBe(409);
  const last = pay(second.id, "199.75");
  const responses = await Promise.all([send(last), send(last)]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await getSalesMetrics(db, businessId)).toEqual({
    count: 1,
    revenue: 35000,
    profit: 20000,
    pendingCost: { count: 0, revenue: 0 },
  });
  expect(await held()).toBeNull();
  expect(await db.reservationEntry.count({ where: { productId } })).toBe(3);
  expect(await getPublicProduct(db, slug, productId)).toBeNull();
});
it("exige devolución para liberar y no permite reabrir con la misma solicitud", async () => {
  const first = open();
  await send(first);
  const cancel = {
    action: "cancel",
    version: first.id,
    id: id(),
    refunded: false,
  };
  expect((await send(cancel)).status).toBe(409);
  expect((await held())?.paidCents).toBe(10000);
  expect((await send({ ...cancel, refunded: true })).status).toBe(200);
  expect((await send(first)).status).toBe(409);
  expect(await getPublicProduct(db, slug, productId)).toMatchObject({
    id: productId,
  });
  expect(
    (
      await db.reservationEntry.aggregate({
        where: { productId },
        _sum: { amountCents: true },
      })
    )._sum.amountCents,
  ).toBe(0);
  expect((await getSalesMetrics(db, businessId)).count).toBe(0);
});
it("impide abonos y apartados ajenos", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await send(open())).status).toBe(401);
  auth.mockResolvedValueOnce({ businessId: id() });
  expect((await send(open())).status).toBe(409);
  const first = open("0");
  expect((await send(first)).status).toBe(200);
  auth.mockResolvedValueOnce({ businessId: id() });
  expect((await send(pay(first.id, "10"))).status).toBe(409);
  expect((await held())?.paidCents).toBe(0);
});
it("serializa una venta y un apartado simultáneos", async () => {
  const results = await Promise.allSettled([
    send(open()).then((r) => r.ok),
    sell().then(() => true),
  ]);
  expect(
    results.filter((r) => r.status === "fulfilled" && r.value),
  ).toHaveLength(1);
  expect(
    Number(!!(await held())) + (await db.sale.count({ where: { productId } })),
  ).toBe(1);
});
it.each(["-1", "0.001", "350", "351", ""])(
  "rechaza anticipo inválido %s",
  async (amount) => {
    expect((await send(open(amount))).ok).toBe(false);
    expect(await held()).toBeNull();
  },
);
