"use client";

import type { ReactNode, RefObject } from "react";
import type { SaleBreakdown } from "@/lib/sale-piece";

/**
 * Confirmación de venta compartida por la app y la demo: pieza, precio publicado,
 * descuento o cobro arriba, importe a cobrar, medio y ganancia, con Cancelar explícito.
 * La ganancia y el aviso de costo llegan ya resueltos según «Ocultar importes».
 */
export function SaleReviewDialog({ dialog, titleId, piece, priceCents, breakdown, method, profit, belowCostNote, pending, error, money, onConfirm, onCancel, onClose, catalogNote = "La pieza saldrá del catálogo al sincronizarse." }: {
  dialog: RefObject<HTMLDialogElement | null>; titleId: string; piece: ReactNode; priceCents: number;
  breakdown: SaleBreakdown | null; method: string; profit: ReactNode; belowCostNote: ReactNode;
  pending: boolean; error: string; money: (cents: number) => string;
  onConfirm: () => void; onCancel: () => void; onClose: () => void; catalogNote?: string;
}) {
  return <dialog ref={dialog} className="share-dialog sale-review" aria-labelledby={titleId}
    onCancel={(event) => { if (pending) event.preventDefault(); }} onClose={onClose}>
    {breakdown && <div className="stack">
      <div><p className="kicker">Confirmar venta</p><h2 id={titleId}>¿Vendes esta pieza?</h2></div>
      {piece}
      <dl className="sale-review-lines">
        <div><dt>Precio publicado</dt><dd>{money(priceCents)}</dd></div>
        {breakdown.discountCents > 0 && <div><dt>Descuento</dt><dd>−{money(breakdown.discountCents)}</dd></div>}
        {breakdown.surchargeCents > 0 && <div><dt>Arriba del publicado</dt><dd>+{money(breakdown.surchargeCents)}</dd></div>}
        <div className="sale-review-total"><dt>Importe a cobrar</dt><dd>{money(breakdown.totalCents)}</dd></div>
        <div><dt>Medio de pago</dt><dd>{method}</dd></div>
        <div><dt>Ganancia estimada</dt><dd>{profit}</dd></div>
      </dl>
      {breakdown.belowCost && belowCostNote}
      <p className="hint">{catalogNote} Elegir el medio no confirma que recibiste el dinero.</p>
      {error && <div className="alert" role="alert">{error}</div>}
      <button type="button" className="button" disabled={pending} onClick={onConfirm}>{pending ? "Registrando venta…" : `Confirmar venta · ${money(breakdown.totalCents)}`}</button>
      <button type="button" className="button secondary" disabled={pending} onClick={onCancel}>Cancelar, no vender</button>
    </div>}
  </dialog>;
}
