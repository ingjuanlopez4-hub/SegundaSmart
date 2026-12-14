import { describe, expect, it } from "vitest";
import { pieceSummary, priceDifferenceText, saleBreakdown, type SalePiece } from "./sale-piece";

const piece: SalePiece = { id: "p", reference: "PZ-024", name: "Chamarra", category: "Ropa", condition: "Buen estado",
  defects: null, photoPath: "/uploads/a.jpg", priceCents: 35000, costCents: 15000, costPending: false };

describe("ficha de la pieza antes de vender", () => {
  it("identifica la pieza con referencia, categoría, estado y precio publicado", () => {
    expect(pieceSummary(piece)).toEqual({
      identity: "PZ-024 · Ropa", condition: "Buen estado", price: "Precio publicado $350.00", confirmLabel: "“Chamarra” (PZ-024)",
    });
  });
  it("muestra los defectos registrados y omite los vacíos", () => {
    expect(pieceSummary({ ...piece, defects: "Mancha en la manga" }).condition).toBe("Buen estado · Mancha en la manga");
    expect(pieceSummary({ ...piece, defects: "   " }).condition).toBe("Buen estado");
  });
});

describe("desglose del importe final", () => {
  it("calcula descuento y ganancia con el precio negociado", () => {
    expect(saleBreakdown(piece, 32000)).toEqual({ totalCents: 32000, discountCents: 3000, surchargeCents: 0, profitCents: 17000, belowCost: false });
  });
  it("sin descuento al cobrar el precio publicado y con sobreprecio si se cobra más", () => {
    expect(saleBreakdown(piece, 35000)).toMatchObject({ discountCents: 0, surchargeCents: 0, profitCents: 20000 });
    expect(saleBreakdown(piece, 36050)).toMatchObject({ discountCents: 0, surchargeCents: 1050 });
  });
  it("marca la venta por debajo del costo", () => {
    expect(saleBreakdown(piece, 14999)).toMatchObject({ profitCents: -1, belowCost: true });
    expect(saleBreakdown(piece, 15000)).toMatchObject({ profitCents: 0, belowCost: false });
  });
  it("no calcula ganancia ni pérdida con costo pendiente", () => {
    expect(saleBreakdown({ ...piece, costPending: true, costCents: 0 }, 10000)).toMatchObject({ profitCents: null, belowCost: false, discountCents: 25000 });
  });
  it.each([null, 0, -100, Number.NaN, 1.5])("devuelve null con un importe inválido (%s)", (amount) => {
    expect(saleBreakdown(piece, amount)).toBeNull();
  });
});

describe("texto bajo el importe", () => {
  it("indica descuento, cobro arriba o igual, con el formato de la app o de la demo", () => {
    expect(priceDifferenceText(saleBreakdown(piece, 32000))).toBe("Descuento de $30.00 sobre el precio publicado.");
    expect(priceDifferenceText(saleBreakdown(piece, 36000))).toBe("$10.00 arriba del precio publicado.");
    expect(priceDifferenceText(saleBreakdown(piece, 35000))).toBe("Igual al precio publicado.");
    expect(priceDifferenceText(saleBreakdown(piece, 32000), (cents) => `$${cents / 100}`)).toBe("Descuento de $30 sobre el precio publicado.");
  });
  it("queda vacío sin importe válido", () => {
    expect(priceDifferenceText(saleBreakdown(piece, null))).toBe("");
  });
});
