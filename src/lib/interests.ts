// Sin dependencias de servidor: la ficha compara las piezas en el navegador.

/** Clave de comparación: «Bolsas » y «bolsas» son la misma categoría. */
export function categoryKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Coincidencia predecible: misma categoría y precio dentro del presupuesto, si lo indicó. */
export function matchingPieces<T extends { category: string; priceCents: number }>(
  interest: { categoryKey: string; maxCents: number | null }, pieces: T[],
) {
  return pieces.filter(piece => categoryKey(piece.category) === interest.categoryKey
    && (interest.maxCents === null || piece.priceCents <= interest.maxCents));
}
