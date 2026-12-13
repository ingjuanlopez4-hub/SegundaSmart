import { describe, expect, it } from "vitest";
import { pieceSummary, type SalePiece } from "./sale-piece";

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
