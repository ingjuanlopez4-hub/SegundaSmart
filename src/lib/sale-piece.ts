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

export type SaleBreakdown = {
  totalCents: number;
  /** Rebaja frente al precio publicado; 0 si se cobra igual o más. */
  discountCents: number;
  /** Cobro por encima del precio publicado; 0 si no lo hay. */
  surchargeCents: number;
  /** Importe final menos costo; null con costo pendiente. */
  profitCents: number | null;
  belowCost: boolean;
};

/** Desglose del importe final contra el precio publicado y el costo. null si el importe no es válido. */
export function saleBreakdown(piece: Pick<SalePiece, "priceCents" | "costCents" | "costPending">, amountCents: number | null): SaleBreakdown | null {
  if (amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0) return null;
  const difference = piece.priceCents - amountCents;
  return {
    totalCents: amountCents,
    discountCents: Math.max(difference, 0),
    surchargeCents: Math.max(-difference, 0),
    profitCents: piece.costPending ? null : amountCents - piece.costCents,
    belowCost: !piece.costPending && amountCents < piece.costCents,
  };
}

/** Texto bajo el importe: descuento, cobro arriba del publicado o igual. Vacío si el importe no es válido. */
export function priceDifferenceText(breakdown: SaleBreakdown | null, money: (cents: number) => string = formatMoney) {
  if (!breakdown) return "";
  if (breakdown.discountCents > 0) return `Descuento de ${money(breakdown.discountCents)} sobre el precio publicado.`;
  if (breakdown.surchargeCents > 0) return `${money(breakdown.surchargeCents)} arriba del precio publicado.`;
  return "Igual al precio publicado.";
}
