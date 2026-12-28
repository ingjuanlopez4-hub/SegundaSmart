import { expect, it } from "vitest";
import { estimateReturn, monthlyReturn, resultRange, summarize } from "./results";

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
  const deal = { id: "v", name: "Mesa", reference: "PZ", sold: 1, price: 35025, cost: 20000, opportunityId: "o", assistedAt: 1, refunded: 0 };
  expect(summarize([deal, { ...deal, id: "v2", price: 10000, cost: null, opportunityId: null, assistedAt: null },
    { ...deal, id: "v3", price: 1000, cost: 500, refunded: 200 }])).toEqual({ total: 46025, linked: 36025, gross: 15525, pending: 1, refunded: 200,
    assisted: { count: 1, total: 35025, margin: 15025, pending: 0 } });
});

it("muestra el retorno solo de un mes completo con referencia, costos y margen conocidos", () => {
  const totals = { gross: 1_345_000, pending: 0, refunded: 0 };
  const profile = { serviceCents: 60000, extraCents: 20000, baselineMarginCents: 1_000_000 };
  expect(monthlyReturn("Mes anterior", totals, profile)).toEqual({ incrementalMargin: 345000, cost: 80000, net: 265000, roi: 331.25 });
  expect(monthlyReturn("Mes anterior", { ...totals, refunded: 345000 }, profile)).toMatchObject({ net: -80000, roi: -100 });
  for (const missing of [
    monthlyReturn("Este mes", totals, profile), monthlyReturn("Mes anterior", totals, null),
    monthlyReturn("Mes anterior", totals, { ...profile, baselineMarginCents: null }),
    monthlyReturn("Mes anterior", { ...totals, pending: 1 }, profile),
    monthlyReturn("Mes anterior", totals, { ...profile, serviceCents: 0, extraCents: 0 }),
  ]) expect(missing).toHaveProperty("reason");
});

it("solo estima retorno con costo positivo y margen incremental explicitado", () => {
  const data = { monthly: 60000, ai: 10000, messaging: 5000, infrastructure: 5000, incrementalMargin: 345000 };
  expect(estimateReturn(data)).toEqual({ cost: 80000, net: 265000, roi: 331.25 });
  expect(estimateReturn({ ...data, incrementalMargin: null }).roi).toBeNull();
  expect(estimateReturn({ ...data, monthly: 0, ai: 0, messaging: 0, infrastructure: 0 }).roi).toBeNull();
  expect(() => estimateReturn({ ...data, ai: 1.5 })).toThrow();
});
