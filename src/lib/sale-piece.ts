import { formatMoney } from "./money";

export type SalePiece = {
  id: string; reference: string; name: string; category: string;
  condition: string; defects: string | null; photoPath: string;
  priceCents: number; costCents: number; costPending: boolean;
};

// Datos que identifican la pieza antes de vender: se muestran en la ficha y en la confirmación.
export function pieceSummary(piece: SalePiece) {
  const defects = piece.defects?.trim();
  return {
    identity: `${piece.reference} · ${piece.category}`,
    condition: defects ? `${piece.condition} · ${defects}` : piece.condition,
    price: `Precio publicado ${formatMoney(piece.priceCents)}`,
    confirmLabel: `“${piece.name}” (${piece.reference})`,
  };
}
