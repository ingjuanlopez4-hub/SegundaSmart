import { expect, it } from "vitest";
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
  const deal = { id: "v", name: "Mesa", reference: "PZ", sold: 1, price: 35025, cost: 20000, opportunityId: "o" };
  expect(summarize([deal, { ...deal, id: "v2", price: 10000, cost: null, opportunityId: null }]))
    .toEqual({ total: 45025, linked: 35025, gross: 15025, pending: 1 });
});

it("solo estima retorno con costo positivo y margen incremental explicitado", () => {
  const data = { monthly: 60000, ai: 10000, messaging: 5000, infrastructure: 5000, incrementalMargin: 345000 };
  expect(estimateReturn(data)).toEqual({ cost: 80000, net: 265000, roi: 331.25 });
  expect(estimateReturn({ ...data, incrementalMargin: null }).roi).toBeNull();
  expect(estimateReturn({ ...data, monthly: 0, ai: 0, messaging: 0, infrastructure: 0 }).roi).toBeNull();
  expect(() => estimateReturn({ ...data, ai: 1.5 })).toThrow();
});
