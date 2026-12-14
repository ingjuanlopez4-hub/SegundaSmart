import type { ReactNode } from "react";

/** Tienda sin piezas: la captura de la primera pieza va antes que los totales en cero (app y demo). */
export function FirstPiece({ action }: { action: ReactNode }) {
  return <section className="first-piece" aria-labelledby="primera-pieza">
    <div><p className="kicker">Tienda nueva</p><h2 id="primera-pieza">Registra tu primera pieza</h2></div>
    <ol className="first-piece-steps" role="list">
      <li><strong>Toma o elige una foto</strong><span>Con la cámara del teléfono o desde tu galería.</span></li>
      <li><strong>Escribe costo y precio</strong><span>La sugerencia de texto y precio es opcional.</span></li>
      <li><strong>Comparte tu catálogo</strong><span>La pieza aparece en tu catálogo público al guardarla.</span></li>
    </ol>
    {action}
  </section>;
}
