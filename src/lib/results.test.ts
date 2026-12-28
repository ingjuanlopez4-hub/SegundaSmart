import { expect, it } from "vitest";
import { simulateReturn } from "./estimate-return";
import { estimateReturn, resultRange, summarize } from "./results";

it("corta los periodos en Hermosillo y rechaza rangos inválidos", () => {
  const now = new Date("2027-01-01T06:30Z");
  expect(resultRange({}, now)?.end).toBe(Date.parse("2027-01-01T07:00Z"));
  expect(resultRange({ periodo: "Esta semana" }, now)?.start).toBe(Date.parse("2026-12-28T07:00Z"));
  expect(resultRange({ periodo: "Mes anterior" }, now)?.start).toBe(Date.parse("2026-11-01T07:00Z"));
  const periodo = "Personalizado";
  expect(resultRange({ periodo, desde: "2026-12-31", hasta: "2026-12-31" }, now)?.end).toBe(resultRange({ periodo: "Hoy" }, now)?.end);
  expect(resultRange({ periodo, desde: "2026-12-31", hasta: "2026-12-29" }, now)).toBeNull();
  expect(resultRange({ periodo, desde: "2026-02-30", hasta: "2026-12-29" }, now)).toBeNull();
});

it("separa costos pendientes y ventas vinculadas sin duplicar el total", () => {
  const deal = { id: "v", productId: "p", name: "Mesa", reference: "PZ", sold: 1, price: 35025, cost: 20000, opportunityId: "o", refunded: 0, interested: 0, assist: null };
  expect(summarize([deal, { ...deal, id: "v2", price: 10000, cost: null, opportunityId: null, interested: 2 }]))
    .toEqual({ total: 45025, linked: 35025, gross: 15025, pending: 1, unconfirmed: 1, assisted: { count: 0, net: 0, margin: 0, pending: 0 } });
  const assist = { conversationId: "c", sentAt: new Date(0) };
  expect(summarize([{ ...deal, assist, refunded: 5025 }, { ...deal, id: "v2", assist, refunded: 35025 }, { ...deal, id: "v3", assist, cost: null }]).assisted)
    .toEqual({ count: 2, net: 65025, margin: 10000, pending: 1 });
});

it("solo estima retorno con costo positivo y margen incremental explicitado", () => {
  const data = { monthly: 60000, ai: 10000, messaging: 5000, infrastructure: 5000, incrementalMargin: 345000 };
  expect(estimateReturn(data)).toEqual({ cost: 80000, net: 265000, roi: 331.25 });
  expect(estimateReturn({ ...data, incrementalMargin: null }).roi).toBeNull();
  expect(estimateReturn({ ...data, monthly: 0, ai: 0, messaging: 0, infrastructure: 0 }).roi).toBeNull();
  expect(() => estimateReturn({ ...data, ai: 1.5 })).toThrow();
});

it("la calculadora redondea ventas hacia abajo y muestra pérdidas", () => {
  const input = { missed: 40, share: 10, price: 35000, cost: 20000, monthly: 30000 };
  expect(simulateReturn(input)).toEqual({ sales: 4, margin: 60000, cost: 30000, net: 30000, roi: 100 });
  expect(simulateReturn({ ...input, missed: 9 })).toMatchObject({ sales: 0, net: -30000, roi: -100 });
  expect(simulateReturn({ ...input, price: 10000 })).toMatchObject({ margin: -40000, net: -70000 });
  expect(simulateReturn({ ...input, monthly: 0 }).roi).toBeNull();
});
