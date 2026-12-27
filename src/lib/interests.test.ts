import { expect, it } from "vitest";
import { categoryKey, matchingPieces } from "./interests";

it("compara categorías sin acentos, mayúsculas ni espacios sobrantes", () => {
  expect(categoryKey("  Artículos   de BEBÉ ")).toBe("articulos de bebe");
});

it("respeta el presupuesto exacto y admite preferencias sin límite", () => {
  const pieces = [["a", "Ropa", 35000], ["b", "ropa ", 35001], ["c", "Hogar", 100]]
    .map(([id, category, priceCents]) => ({ id: id as string, category: category as string, priceCents: priceCents as number }));
  const ids = (maxCents: number | null) => matchingPieces({ categoryKey: "ropa", maxCents }, pieces).map(p => p.id);
  expect(ids(35000)).toEqual(["a"]);
  expect(ids(null)).toEqual(["a", "b"]);
  expect(ids(1)).toEqual([]);
});
