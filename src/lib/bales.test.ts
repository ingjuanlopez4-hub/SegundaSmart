import { describe, expect, it } from "vitest";
import { pieceCost, report, type LotItem } from "./bales";

const lot = { quantity: 100, investment: 400000 };
const sold: LotItem = {
  product: { costCents: 4000, sale: { amountCents: 13000 }, reservation: null, entries: [] },
  movements: [{ amountCents: 13000 }],
};

describe("control de pacas", () => {
  it("separa ganancia y recuperación aun con existencias sin capturar", () => {
    expect(report({ ...lot, items: Array(35).fill(sold) })).toEqual({
      average: 4000, cost: 140000, gross: 315000, recovery: 55000, remaining: 65,
      stockCost: 260000, sold: 35, held: 0, sales: 455000, cash: 455000, due: 0, available: 0, unlisted: 65,
    });
  });

  it("incluye abonos y descuenta devoluciones sin sumar saldos ni contar liquidaciones dos veces", () => {
    const entries = [2000, -2000, 3000].map(amountCents => ({ amountCents }));
    const held = { product: { ...sold.product, sale: null, entries, reservation: { paidCents: 3000 } }, movements: [] };
    const paid = { product: { ...sold.product, entries: [...entries, { amountCents: 10000 }] }, movements: [] };
    const partial = { ...sold, movements: [{ amountCents: 5000 }, { amountCents: -1000 }] };
    expect(report({ ...lot, items: [held, paid, partial] })).toMatchObject({
      cash: 20000, held: 1, sold: 2, due: 9000, sales: 26000, gross: 18000, recovery: -380000,
    });
  });

  it("distribuye hasta el último centavo", () => {
    expect([0, 1, 2].map(i => pieceCost({ quantity: 3, investment: 10000 }, i))).toEqual([3334, 3333, 3333]);
  });
});
