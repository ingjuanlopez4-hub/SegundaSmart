import { questions, suggestReply } from "./demo-chat";
import { expect, it } from "vitest";
import { dailyReceipts, catalog, changeShop, demoBalance, example, totals, status } from "./demo";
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
  expect(totals(shop.pieces)).toMatchObject({
    count: 1,
    pending: 1,
    profit: 0,
  });
  expect(totals(shop.pieces, new Date(0))).toMatchObject({
    count: 0,
    profit: 0,
    revenue: 0,
    pending: 0,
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
  expect(demoBalance(piece)).toEqual({ net: 35000, due: 0 });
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
it("cuenta las ventas del día con el corte de Hermosillo", () => {
  const shop = example();
  const sold = shop.pieces.find((p) => p.sale)!;
  // 23:30 del 1 de diciembre en Hermosillo (UTC-7) ya es 2 de diciembre en UTC.
  sold.sale!.date = Date.parse("2026-12-02T06:30:00Z");
  const night = new Date("2026-12-02T06:45:00Z");
  expect(totals(shop.pieces, night)).toMatchObject({
    label: "martes, 1 de diciembre",
    count: 1,
    revenue: 42000,
    profit: 21000,
  });
  expect(totals(shop.pieces, new Date("2026-12-02T07:30:00Z")).count).toBe(0);
});

it("completa a cero el costo pendiente tras vender sin alterar la venta", () => {
  const shop = example();
  const piece = shop.pieces[1];
  const before = totals(shop.pieces);
  changeShop(shop, { type: "sell", piece, deal: { amount: "280", method: "Efectivo" } });
  expect(totals(shop.pieces).pending).toBe(1);
  changeShop(shop, { type: "cost", piece, cost: "0" });
  expect(totals(shop.pieces)).toMatchObject({ pending: 0, profit: before.profit + 28000 });
  expect(() => changeShop(shop, { type: "cost", piece, cost: "1" })).toThrow();
  expect(catalog(shop).some(p => p.code === piece.code)).toBe(false);
});

it("simula cobros parciales y reembolsos sin duplicar ventas ni reabrir deuda", () => {
  const shop = example();
  const piece = shop.pieces[3];
  const before = totals(shop.pieces);
  const action = (amount: string, kind: "payment" | "refund" = "payment") =>
    ({ type: "movement", piece, movement: { kind, amount, method: "Transferencia" } } as const);
  expect(demoBalance(piece)).toEqual({ net: 0, due: 42000 });
  const stale = structuredClone(action("100"));
  changeShop(shop, action("100"));
  expect(() => changeShop(shop, stale)).toThrow();
  expect(demoBalance(piece)).toEqual({ net: 10000, due: 32000 });
  expect(() => changeShop(shop, action("320.01"))).toThrow();
  expect(() => changeShop(shop, action("101", "refund"))).toThrow();
  expect(() => changeShop(shop, action("0"))).toThrow();
  expect(() => changeShop(shop, { ...action("10"), piece: shop.pieces[0] })).toThrow();
  changeShop(shop, action("320"));
  changeShop(shop, action("50", "refund"));
  expect(demoBalance(piece)).toEqual({ net: 37000, due: 0 });
  expect(totals(shop.pieces)).toEqual(before);
});

it("separa el dinero recibido de la venta y permite un neto negativo al día siguiente", () => {
  const shop = example();
  const piece = shop.pieces[3];
  const now = new Date("2026-12-02T07:30:00Z");
  const start = Date.parse("2026-12-02T07:00:00Z");
  const payment = { action: "payment", method: "Efectivo", amountCents: 42000 };
  piece.sale!.date = start - 1;
  piece.movements = [
    { ...payment, createdAt: start - 1 },
    { ...payment, action: "refund", amountCents: -2500, createdAt: start },
    { ...payment, createdAt: start + 86_400_000 },
  ];
  expect(dailyReceipts(shop.pieces, now)).toMatchObject({
    received: 0, returned: 2500, net: -2500, rows: [{ code: "#021", label: "Reembolso" }],
  });
});

it("incluye anticipos y devoluciones de apartados sin contar dos veces la liquidación", () => {
  const shop = example();
  const now = new Date("2026-12-02T15:00:00Z");
  expect(dailyReceipts(shop.pieces, now).rows).toHaveLength(0);
  const entry = { action: "open", method: "Transferencia", amountCents: 10000, createdAt: now };
  shop.pieces[0].entries = [entry, { ...entry, action: "cancel", method: null, amountCents: -10000 }];
  shop.pieces[3].entries = [
    { ...entry, action: "pay", amountCents: 32000, createdAt: now.getTime() + 1 },
    entry,
  ];
  const result = dailyReceipts(shop.pieces, now);
  expect(result).toMatchObject({ received: 52000, returned: 10000, net: 42000 });
  expect(result.rows.map(row => row.label)).toEqual(["Abono", "Anticipo", "Devolución", "Anticipo"]);
});

it("la demo conserva el lote, respeta la cuota y recupera la segunda foto al ampliarla", () => {
  let shop = example();
  const before = structuredClone(shop.pieces);
  const retry = { type: "message", action: "recover", photo: "chamarra" } as const;
  shop = changeShop(shop, retry);
  shop = changeShop(shop, retry);
  expect(shop.chat?.photos).toEqual(["chamarra"]);
  const second = { ...retry, photo: "bolsa" } as const;
  expect(() => changeShop(shop, second)).toThrow(/espacio/);
  shop = changeShop(shop, { type: "message", action: "expand" });
  shop = changeShop(shop, second);
  expect(shop.chat?.photos).toEqual(["chamarra", "bolsa"]);
  expect(() => changeShop(shop, { type: "message", action: "reply", body: " " })).toThrow();
  shop = changeShop(shop, { type: "message", action: "reply", body: "  Voy a revisar. " });
  expect(shop.chat?.replies).toEqual(["Voy a revisar."]);
  shop = changeShop(shop, { type: "message", action: "restart" });
  expect(shop.chat?.photos).toEqual([]);
  expect(shop.chat?.replies).toEqual([]);
  expect(shop.pieces).toEqual(before);
});

it("la demo sugiere con el motor real y deja de ofrecer lo que se vende", () => {
  const shop = example();
  const price = suggestReply(questions[0], catalog(shop));
  expect(price.body).toContain("Bolsa negra (#023) está disponible en $280.00 MXN.");
  expect(suggestReply(questions[3], catalog(shop)).notices).toEqual([expect.stringContaining("descuento")]);
  for (const question of questions) expect(suggestReply(question, catalog(shop)).body).not.toMatch(/150\.00|210\.00|Jeans|Cliente de ejemplo/);
  const sold = { ...shop, pieces: shop.pieces.map(p => p.code === "#023" ? { ...p, held: true } : p) };
  expect(suggestReply(questions[0], catalog(sold)).body).not.toContain("280.00");
});
