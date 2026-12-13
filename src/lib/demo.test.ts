import { expect, it } from "vitest";
import { catalog, changeShop, example, totals, status } from "./demo";
it("negocia #024 sin tocar el precio publicado ni duplicar la venta", () => {
  const shop = example();
  const piece = structuredClone(shop.pieces[0]);
  const before = totals(shop.pieces);
  expect(catalog(shop)[0]).not.toHaveProperty("cost");
  const action = {
    type: "sell",
    piece,
    deal: { amount: "320", method: "Transferencia" },
  } as const;
  changeShop(shop, action);
  const sold = shop.pieces[0];
  expect(sold.price).toBe(35000);
  expect(sold.sale).toMatchObject({ amount: 32000, method: "Transferencia" });
  expect(totals(shop.pieces).profit - before.profit).toBe(17000);
  expect(status(sold)).toBe("Vendida");
  expect(catalog(shop).some((p) => p.code === "#024")).toBe(false);
  expect(() => changeShop(shop, action)).toThrow();
  expect(totals(shop.pieces).revenue - before.revenue).toBe(32000);
});
it("impide vender apartados y rechaza medios inválidos", () => {
  const shop = example();
  for (const piece of [shop.pieces[0], shop.pieces[2]]) {
    expect(() =>
      changeShop(shop, {
        type: "sell",
        piece,
        deal: {
          amount: "100",
          method: piece.held ? "Efectivo" : ("Otro" as "Efectivo"),
        },
      }),
    ).toThrow();
  }
});
it("distingue el costo pendiente de cero y separa días", () => {
  const shop = changeShop(example(true), {
    type: "save",
    draft: {
      name: "Prenda",
      price: "350",
      cost: "",
      size: "M",
      batch: "Lote 2",
      photo: "/demo/bolsa.webp",
      description: "",
    },
  });
  const piece = shop.pieces[0];
  expect(piece.cost).toBeNull();
  changeShop(shop, {
    type: "sell",
    piece,
    deal: { amount: "320", method: "Efectivo" },
  });
  expect(totals(shop.pieces).incomplete).toBe(true);
  expect(totals(shop.pieces, new Date(0))).toEqual({
    profit: 0,
    revenue: 0,
    incomplete: false,
  });
});
it("conserva el saldo en la demo y registra solo la liquidación", () => {
  const shop = example();
  const piece = shop.pieces[0];
  const before = totals(shop.pieces);
  const version = crypto.randomUUID();
  changeShop(shop, {
    type: "reserve",
    piece,
    operation: {
      action: "open",
      holder: "Ana",
      amount: "100",
      method: "Efectivo",
      id: version,
    },
  });
  expect(piece.reservation?.paidCents).toBe(10000);
  expect(status(piece)).toBe("Apartada");
  expect(catalog(shop).find((p) => p.code === piece.code)).toBeUndefined();
  expect(totals(shop.pieces)).toEqual(before);
  changeShop(shop, {
    type: "reserve",
    piece,
    operation: {
      action: "pay",
      amount: "250",
      method: "Transferencia",
      version,
      id: crypto.randomUUID(),
    },
  });
  expect(piece.sale?.amount).toBe(35000);
  expect(status(piece)).toBe("Vendida");
  expect(totals(shop.pieces).profit - before.profit).toBe(20000);
});

it("la demo exige el costo o la casilla «Aún no sé el costo», como la app", async () => {
  const { demoCostProblem } = await import("./demo");
  const { COST_CONFLICT, COST_REQUIRED } = await import("./validation");
  expect(demoCostProblem("120", false)).toBeNull();
  expect(demoCostProblem("", true)).toBeNull();
  expect(demoCostProblem("", false)).toBe(COST_REQUIRED);
  expect(demoCostProblem("  ", false)).toBe(COST_REQUIRED);
  expect(demoCostProblem("120", true)).toBe(COST_CONFLICT);
});
