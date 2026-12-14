"use client";

/** Sugerencia recibida. Lo aplicado llega a campos vacíos; el resto se ofrece sin borrar lo escrito. */
export type Proposal = {
  source: "ai" | "local";
  description: string;
  price?: string;
  range?: { min: string; max: string; explanation: string };
  descriptionApplied: boolean;
  priceApplied: boolean;
  /** Texto propio antes de reemplazarlo, para poder deshacer. */
  previousDescription?: string;
};

export function SuggestionProposal({ proposal, disabled, onUseDescription, onUndoDescription, onUsePrice, onClose }: {
  proposal: Proposal; disabled: boolean;
  onUseDescription: () => void; onUndoDescription: () => void; onUsePrice: () => void; onClose: () => void;
}) {
  return <section className="suggestion-proposal" aria-labelledby="sugerencia-titulo">
    <div className="suggestion-proposal-head"><h2 id="sugerencia-titulo">{proposal.source === "ai" ? "Sugerencia con IA" : "Sugerencia local"}</h2><span className="hint">Revísala antes de guardar. No es una tasación.</span></div>
    <div className="stack">
      <strong>Descripción propuesta</strong>
      {!proposal.descriptionApplied && <p className="suggestion-text">{proposal.description}</p>}
      <p className="hint" role="status">{proposal.descriptionApplied
        ? proposal.previousDescription !== undefined ? "Reemplazó tu descripción. Puedes editarla o deshacer." : "Se colocó en la descripción, que estaba vacía. Puedes editarla."
        : "Tu descripción no cambió."}</p>
      <div className="cluster">
        {!proposal.descriptionApplied && <button type="button" className="button secondary" disabled={disabled} onClick={onUseDescription}>Reemplazar mi descripción</button>}
        {proposal.descriptionApplied && proposal.previousDescription !== undefined && <button type="button" className="button secondary" disabled={disabled} onClick={onUndoDescription}>Deshacer reemplazo</button>}
      </div>
    </div>
    <div className="stack">
      {proposal.price ? <>
        <strong>Precio sugerido: ${proposal.price} MXN</strong>
        {proposal.range && <span className="hint">Rango orientativo ${proposal.range.min}–${proposal.range.max} MXN, también en «Precio orientativo».</span>}
        <p className="hint" role="status">{proposal.priceApplied ? "Se colocó en el precio de venta, que estaba vacío. Puedes cambiarlo." : "Tu precio de venta no cambió."}</p>
        {!proposal.priceApplied && <div className="cluster"><button type="button" className="button secondary" disabled={disabled} onClick={onUsePrice}>Usar precio sugerido</button></div>}
      </> : <p className="hint">Sin costo no sugerimos precio. Escribe el costo y pide otra sugerencia para recibir uno, o define tú el precio.</p>}
    </div>
    <button type="button" className="link-button" disabled={disabled} onClick={onClose}>Cerrar sugerencia</button>
  </section>;
}
